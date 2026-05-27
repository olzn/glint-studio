import type { ActiveEffect, EffectBlock, ShaderParam } from './types';
import { getEffect } from './effects/index';
import { resolveUtils, type UtilId } from './effects/utils';

const VERTEX_SOURCE = `attribute vec2 a_position;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}`;

export { VERTEX_SOURCE };

export interface ComposeResult {
  glsl: string;
  params: ShaderParam[];
}

/**
 * Compose a complete fragment shader from a list of active effects.
 * Returns the GLSL source and the resolved parameter list with
 * instance-scoped uniform names.
 */
/** Compute equally-spaced stop positions for N colors. */
export function equalStops(count: number): number[] {
  if (count <= 1) return count === 1 ? [0.5] : [];
  return Array.from({ length: count }, (_, i) => i / (count - 1));
}

export function compose(activeEffects: ActiveEffect[], colorCount: number = 0, colorStops?: number[]): ComposeResult {
  const allParams: ShaderParam[] = [];
  const requiredUtils = new Set<UtilId>();

  // Gather enabled effects sorted by category order
  const enabledEffects: Array<{ effect: ActiveEffect; block: EffectBlock }> = [];
  for (const ae of activeEffects) {
    if (!ae.enabled) continue;
    const block = getEffect(ae.blockId);
    if (!block) continue;
    enabledEffects.push({ effect: ae, block });
  }

  // Sort by category bucket (uv < generator < post) but preserve user order within each category
  const categoryBucket = (order: number) => Math.floor(order / 100);
  enabledEffects.sort((a, b) => categoryBucket(a.block.order) - categoryBucket(b.block.order));

  // Collect required utils
  for (const { block } of enabledEffects) {
    for (const u of block.requiredUtils) {
      requiredUtils.add(u);
    }
  }

  // Build per-effect uniform declarations and resolve params
  const uniformDeclarations: string[] = [];

  for (const { effect, block } of enabledEffects) {
    for (const param of block.params) {
      const scopedId = `${effect.instanceId}_${param.id}`;
      const uniformName = `u_${scopedId}`;
      const resolvedParam: ShaderParam = {
        ...param,
        id: scopedId,
        uniformName,
      };
      allParams.push(resolvedParam);

      const glslType = paramTypeToGlsl(param.type);
      uniformDeclarations.push(`uniform ${glslType} ${uniformName};`);
    }

    // Synthetic alpha (opacity) param
    const alphaParam = createAlphaParam(effect.instanceId);
    allParams.push(alphaParam);
    uniformDeclarations.push(`uniform float ${alphaParam.uniformName};`);
  }

  // Build snippet sections
  interface AlphaSnippet { snippet: string; alphaUniform: string; }
  interface SceneBlurLayer { amountUniform: string; alphaUniform: string; }
  const uvTransformSnippets: AlphaSnippet[] = [];
  const postSnippets: AlphaSnippet[] = [];
  const sceneBlurLayers: SceneBlurLayer[] = [];

  interface GeneratorLayer {
    snippet: string;
    postMixSnippet: string | null;
    alphaUniform: string;
  }
  const generators: GeneratorLayer[] = [];

  for (const { effect, block } of enabledEffects) {
    const body = replaceParams(block.glslBody, effect.instanceId, block.params);
    const alphaUniform = `u_${effect.instanceId}_alpha`;

    if (block.postProcessKind === 'scene-blur') {
      sceneBlurLayers.push({
        amountUniform: `u_${effect.instanceId}_amount`,
        alphaUniform,
      });
      continue;
    }

    switch (block.category) {
      case 'uv-transform':
        uvTransformSnippets.push({ snippet: `  // [${block.name}]\n  ${indent(body)}`, alphaUniform });
        break;
      case 'generator':
        generators.push({
          snippet: `  // [${block.name}]\n  ${indent(body)}`,
          postMixSnippet: block.postMixGlsl
            ? `  // [${block.name} post-mix]\n  ${indent(replaceParams(block.postMixGlsl, effect.instanceId, block.params))}`
            : null,
          alphaUniform,
        });
        break;
      case 'post':
        postSnippets.push({ snippet: `  // [${block.name}]\n  ${indent(body)}`, alphaUniform });
        break;
    }
  }

  // Assemble complete shader
  const lines: string[] = [];
  lines.push('precision mediump float;');
  lines.push('uniform float u_time;');
  lines.push('uniform vec2 u_resolution;');

  // Dynamic color + stop uniforms
  for (let i = 0; i < colorCount; i++) {
    lines.push(`uniform vec3 u_color${i};`);
  }
  if (colorCount >= 2) {
    for (let i = 0; i < colorCount; i++) {
      lines.push(`uniform float u_stop${i};`);
    }
  }

  if (uniformDeclarations.length > 0) {
    lines.push('');
    lines.push(...uniformDeclarations);
  }

  // Utility functions
  const utilsCode = resolveUtils([...requiredUtils]);
  if (utilsCode.trim()) {
    lines.push('');
    lines.push(utilsCode.trim());
  }

  // Color ramp function
  lines.push('');
  lines.push(generateColorRamp(colorCount));

  lines.push('');
  lines.push('vec3 renderScene(vec2 sampleUv) {');
  lines.push('  vec2 uv = sampleUv;');
  lines.push('  float aspect = u_resolution.x / u_resolution.y;');
  lines.push('  vec2 st = uv * vec2(aspect, 1.0);');
  lines.push('  float t = u_time;');
  lines.push('  vec3 color = vec3(0.0);');
  lines.push('  float mixFactor = 0.5;');

  if (uvTransformSnippets.length > 0) {
    lines.push('');
    for (let i = 0; i < uvTransformSnippets.length; i++) {
      const { snippet, alphaUniform } = uvTransformSnippets[i];
      lines.push(`  vec2 _preUv${i} = uv;`);
      lines.push(`  vec2 _preSt${i} = st;`);
      lines.push(snippet);
      lines.push(`  uv = mix(_preUv${i}, uv, ${alphaUniform});`);
      lines.push(`  st = mix(_preSt${i}, st, ${alphaUniform});`);
    }
  }

  if (generators.length > 0) {
    // First generator: sets mixFactor, then compute initial color
    lines.push('');
    lines.push(generators[0].snippet);
    lines.push('');
    lines.push(`  color = colorRamp(mixFactor) * ${generators[0].alphaUniform};`);
    if (generators[0].postMixSnippet) {
      lines.push('');
      lines.push(generators[0].postMixSnippet);
    }

    // Subsequent generators: layer on top of existing color
    for (let i = 1; i < generators.length; i++) {
      lines.push('');
      lines.push(`  vec3 _prevColor${i} = color;`);
      lines.push('  mixFactor = 0.5;');
      lines.push('');
      lines.push(generators[i].snippet);
      lines.push('');
      lines.push(`  float _layerBlend${i} = smoothstep(0.0, 1.0, abs(mixFactor - 0.5) * 2.0);`);
      lines.push(`  color = mix(_prevColor${i}, colorRamp(mixFactor), _layerBlend${i} * ${generators[i].alphaUniform});`);
      if (generators[i].postMixSnippet) {
        lines.push('');
        lines.push(generators[i].postMixSnippet!);
      }
    }
  } else {
    lines.push('');
    lines.push('  color = colorRamp(mixFactor);');
  }

  lines.push('');
  lines.push('  return clamp(color, 0.0, 1.0);');
  lines.push('}');

  if (sceneBlurLayers.length > 0) {
    lines.push('');
    lines.push(`vec3 blurScene(vec2 uv, vec2 radius) {
  vec2 r = max(radius, vec2(0.0));
  if (max(r.x, r.y) <= 0.00001) {
    return renderScene(uv);
  }

  vec3 blurred = renderScene(clamp(uv, vec2(0.0), vec2(1.0))) * 0.10;

  vec2 innerAxis = r * 0.75;
  blurred += renderScene(clamp(uv + vec2( innerAxis.x,  0.0), vec2(0.0), vec2(1.0))) * 0.06;
  blurred += renderScene(clamp(uv + vec2(-innerAxis.x,  0.0), vec2(0.0), vec2(1.0))) * 0.06;
  blurred += renderScene(clamp(uv + vec2( 0.0,  innerAxis.y), vec2(0.0), vec2(1.0))) * 0.06;
  blurred += renderScene(clamp(uv + vec2( 0.0, -innerAxis.y), vec2(0.0), vec2(1.0))) * 0.06;

  vec2 innerDiagonal = r * 0.95 * 0.70710678;
  blurred += renderScene(clamp(uv + vec2( innerDiagonal.x,  innerDiagonal.y), vec2(0.0), vec2(1.0))) * 0.055;
  blurred += renderScene(clamp(uv + vec2(-innerDiagonal.x,  innerDiagonal.y), vec2(0.0), vec2(1.0))) * 0.055;
  blurred += renderScene(clamp(uv + vec2( innerDiagonal.x, -innerDiagonal.y), vec2(0.0), vec2(1.0))) * 0.055;
  blurred += renderScene(clamp(uv + vec2(-innerDiagonal.x, -innerDiagonal.y), vec2(0.0), vec2(1.0))) * 0.055;

  vec2 midAxis = r * 1.9;
  blurred += renderScene(clamp(uv + vec2( midAxis.x,  0.0), vec2(0.0), vec2(1.0))) * 0.045;
  blurred += renderScene(clamp(uv + vec2(-midAxis.x,  0.0), vec2(0.0), vec2(1.0))) * 0.045;
  blurred += renderScene(clamp(uv + vec2( 0.0,  midAxis.y), vec2(0.0), vec2(1.0))) * 0.045;
  blurred += renderScene(clamp(uv + vec2( 0.0, -midAxis.y), vec2(0.0), vec2(1.0))) * 0.045;

  vec2 midDiagonal = r * 2.4 * 0.70710678;
  blurred += renderScene(clamp(uv + vec2( midDiagonal.x,  midDiagonal.y), vec2(0.0), vec2(1.0))) * 0.035;
  blurred += renderScene(clamp(uv + vec2(-midDiagonal.x,  midDiagonal.y), vec2(0.0), vec2(1.0))) * 0.035;
  blurred += renderScene(clamp(uv + vec2( midDiagonal.x, -midDiagonal.y), vec2(0.0), vec2(1.0))) * 0.035;
  blurred += renderScene(clamp(uv + vec2(-midDiagonal.x, -midDiagonal.y), vec2(0.0), vec2(1.0))) * 0.035;

  vec2 farAxis = r * 3.3;
  blurred += renderScene(clamp(uv + vec2( farAxis.x,  0.0), vec2(0.0), vec2(1.0))) * 0.03;
  blurred += renderScene(clamp(uv + vec2(-farAxis.x,  0.0), vec2(0.0), vec2(1.0))) * 0.03;
  blurred += renderScene(clamp(uv + vec2( 0.0,  farAxis.y), vec2(0.0), vec2(1.0))) * 0.03;
  blurred += renderScene(clamp(uv + vec2( 0.0, -farAxis.y), vec2(0.0), vec2(1.0))) * 0.03;

  return blurred;
}`);
  }

  lines.push('');
  lines.push('void main() {');
  lines.push('  vec2 uv = gl_FragCoord.xy / u_resolution;');
  lines.push('  float aspect = u_resolution.x / u_resolution.y;');
  lines.push('  vec2 st = uv * vec2(aspect, 1.0);');
  lines.push('  float t = u_time;');
  lines.push('  float mixFactor = 0.5;');
  lines.push('  vec3 color = renderScene(uv);');

  if (sceneBlurLayers.length > 0) {
    lines.push('');
    for (let i = 0; i < sceneBlurLayers.length; i++) {
      const { amountUniform, alphaUniform } = sceneBlurLayers[i];
      lines.push(`  vec3 _preBlur${i} = color;`);
      lines.push(`  float _blurRadius${i} = clamp(${amountUniform}, 0.0, 0.14);`);
      lines.push(`  color = blurScene(uv, vec2(_blurRadius${i} / aspect, _blurRadius${i}));`);
      lines.push(`  color = mix(_preBlur${i}, color, ${alphaUniform});`);
    }
  }

  if (postSnippets.length > 0) {
    lines.push('');
    for (let i = 0; i < postSnippets.length; i++) {
      const { snippet, alphaUniform } = postSnippets[i];
      lines.push(`  vec3 _prePost${i} = color;`);
      lines.push(snippet);
      lines.push(`  color = mix(_prePost${i}, color, ${alphaUniform});`);
    }
  }

  lines.push('');
  lines.push('  color = clamp(color, 0.0, 1.0);');
  lines.push('  gl_FragColor = vec4(color, 1.0);');
  lines.push('}');

  return {
    glsl: lines.join('\n'),
    params: allParams,
  };
}

/** Replace $paramName placeholders with instance-scoped uniform names. */
function replaceParams(
  glsl: string,
  instanceId: string,
  params: ShaderParam[]
): string {
  let result = glsl.replace(/\$alpha\b/g, `u_${instanceId}_alpha`);
  for (const p of params) {
    const uniformName = `u_${instanceId}_${p.id}`;
    // Replace $paramId with the uniform name
    result = result.replace(new RegExp(`\\$${p.id}\\b`, 'g'), uniformName);
  }
  return result;
}

function indent(code: string): string {
  return code
    .split('\n')
    .map((line, i) => (i === 0 ? line : '  ' + line))
    .join('\n');
}

function paramTypeToGlsl(type: string): string {
  switch (type) {
    case 'float': return 'float';
    case 'color': return 'vec3';
    case 'vec2': return 'vec2';
    case 'int': return 'int';
    case 'bool': return 'float';
    case 'select': return 'float';
    default: return 'float';
  }
}

/** Generate the colorRamp() GLSL function based on the number of active colors. */
function generateColorRamp(colorCount: number): string {
  if (colorCount === 0) {
    return `vec3 colorRamp(float t) {
  return vec3(0.0);
}`;
  }
  if (colorCount === 1) {
    return `vec3 colorRamp(float t) {
  return u_color0;
}`;
  }
  // 2+ colors: chain of mix() calls using stop uniforms
  const bodyLines: string[] = [];
  bodyLines.push(`vec3 colorRamp(float t) {`);
  bodyLines.push(`  float _ct = clamp(t, 0.0, 1.0);`);
  bodyLines.push(`  vec3 c = u_color0;`);
  for (let i = 1; i < colorCount; i++) {
    bodyLines.push(`  c = mix(c, u_color${i}, clamp((_ct - u_stop${i - 1}) / max(u_stop${i} - u_stop${i - 1}, 0.001), 0.0, 1.0));`);
  }
  bodyLines.push(`  return c;`);
  bodyLines.push(`}`);
  return bodyLines.join('\n');
}

/** Create the synthetic per-effect alpha (opacity) param. */
export function createAlphaParam(instanceId: string): ShaderParam {
  return {
    id: `${instanceId}_alpha`,
    label: 'Opacity',
    type: 'float',
    defaultValue: 1.0,
    min: 0,
    max: 1,
    step: 0.01,
    uniformName: `u_${instanceId}_alpha`,
    glslDefault: '1.0',
    group: 'blend',
  };
}

/** Generate a short random instance ID (6 chars). */
export function generateInstanceId(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let id = '';
  for (let i = 0; i < 6; i++) {
    id += chars[Math.floor(Math.random() * chars.length)];
  }
  return id;
}
