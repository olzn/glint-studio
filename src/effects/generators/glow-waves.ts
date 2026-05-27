import type { EffectBlock } from '../../types';

export const glowWavesEffect: EffectBlock = {
  id: 'glow-waves',
  name: 'Glow Waves',
  description: 'Sine-wave displacement with breathing glow',
  category: 'generator',
  order: 140,
  requiredUtils: ['hash', 'noise', 'fbm'],
  params: [
    {
      id: 'maskStart',
      label: 'Mask Start',
      type: 'float',
      defaultValue: 0.45,
      min: 0,
      max: 1,
      step: 0.01,
      uniformName: '',
      glslDefault: '0.45',
      group: 'mask',
    },
    {
      id: 'waveFreq',
      label: 'Wave Frequency',
      type: 'float',
      defaultValue: 5.0,
      min: 1.0,
      max: 20.0,
      step: 0.1,
      uniformName: '',
      glslDefault: '5.0',
      group: 'waves',
    },
    {
      id: 'waveSpeed',
      label: 'Wave Speed',
      type: 'float',
      defaultValue: 0.25,
      min: 0,
      max: 2.0,
      step: 0.01,
      uniformName: '',
      glslDefault: '0.25',
      group: 'waves',
    },
    {
      id: 'displacement',
      label: 'Displacement',
      type: 'float',
      defaultValue: 0.30,
      min: 0,
      max: 0.8,
      step: 0.01,
      uniformName: '',
      glslDefault: '0.30',
      group: 'waves',
    },
    {
      id: 'rampMode',
      label: 'Ramp Flow',
      type: 'select',
      defaultValue: 0,
      uniformName: '',
      glslDefault: '0.0',
      group: 'gradient',
      options: [
        { label: 'Height', value: 0 },
        { label: 'Horizon', value: 1 },
      ],
    },
    {
      id: 'rampStart',
      label: 'Ramp Start',
      type: 'float',
      defaultValue: 0.0,
      min: 0,
      max: 1,
      step: 0.01,
      uniformName: '',
      glslDefault: '0.0',
      group: 'gradient',
    },
    {
      id: 'rampEnd',
      label: 'Ramp End',
      type: 'float',
      defaultValue: 1.0,
      min: 0,
      max: 1,
      step: 0.01,
      uniformName: '',
      glslDefault: '1.0',
      group: 'gradient',
    },
    {
      id: 'rampWarp',
      label: 'Ramp Warp',
      type: 'float',
      defaultValue: 0.45,
      min: 0,
      max: 1,
      step: 0.01,
      uniformName: '',
      glslDefault: '0.45',
      group: 'gradient',
    },
    {
      id: 'rampMotion',
      label: 'Ramp Motion',
      type: 'float',
      defaultValue: 0.12,
      min: 0,
      max: 0.5,
      step: 0.01,
      uniformName: '',
      glslDefault: '0.12',
      group: 'gradient',
    },
    {
      id: 'brightness',
      label: 'Brightness Pulse',
      type: 'float',
      defaultValue: 0.3,
      min: 0,
      max: 1.0,
      step: 0.01,
      uniformName: '',
      glslDefault: '0.3',
      group: 'effects',
    },
    {
      id: 'breathEnabled',
      label: 'Glow Color',
      type: 'bool',
      defaultValue: 0,
      uniformName: '',
      glslDefault: '0.0',
      group: 'colors',
    },
    {
      id: 'breathColor',
      label: 'Glow Color',
      type: 'color',
      defaultValue: '#1a0a00',
      uniformName: '',
      glslDefault: 'vec3(0.10, 0.04, 0.0)',
      group: 'colors',
    },
  ],
  glslBody: `{
  vec2 _guv = uv;
  _guv.y = 1.0 - _guv.y;
  float _mask = smoothstep($maskStart, 1.0, _guv.y);
  float _intensity = _mask * _mask;

  float _w1 = sin(st.x * $waveFreq - t * $waveSpeed + st.y * 0.8);
  float _w2 = sin(st.x * 3.2 + t * 0.18 + 1.4) * 0.7;
  float _w3 = sin(st.x * 8.0 - t * 0.30 - st.y * 1.2 + 2.8) * 0.4;
  float _w4 = sin(st.x * 1.8 + t * 0.12 + st.y * 0.5 + 4.1) * 0.5;
  float _w5 = sin(st.x * 6.3 - t * 0.14 + st.y * 1.7 + 0.9) * 0.35;
  float _w6 = sin(st.x * 2.1 + t * 0.23 - st.y * 0.6 + 5.7) * 0.55;
  float _w7 = sin(st.x * 11.0 - t * 0.08 + st.y * 2.3 + 3.1) * 0.2;
  float _w8 = sin(st.x * 0.9 + t * 0.07 + st.y * 0.3 + 7.4) * 0.65;
  float _wave = (_w1 + _w2 + _w3 + _w4 + _w5 + _w6 + _w7 + _w8) / 4.35;

  float _displaceAmount = _intensity * $displacement;
  float _yDisplace = _wave * _displaceAmount;

  float _gradY = _guv.y + _yDisplace;
  _gradY = clamp(_gradY, 0.0, 1.0);

  float _gradientPos = mix(_guv.y, _gradY, _mask);
  float _heightRamp = mix($rampStart, $rampEnd, _gradientPos);

  float _flowTime = t * $waveSpeed;
  float _flowFreq1 = $waveFreq * 0.22 + 0.8;
  float _flowFreq2 = $waveFreq * 0.41 + 1.6;
  float _flow1 = sin(uv.x * 6.283185 * _flowFreq1 - _flowTime * 6.0 + st.y * 1.2);
  float _flow2 = sin(uv.x * 6.283185 * _flowFreq2 + _flowTime * 3.5 + _wave * 1.2);
  float _flow = (_flow1 * 0.65 + _flow2 * 0.35) * _mask;
  float _sway = sin(_flowTime * 8.0) * $rampMotion * 0.35;

  float _horizonPos = clamp(uv.x + _sway + _yDisplace * $rampWarp + _flow * $rampMotion, 0.0, 1.0);
  float _horizonRamp = mix($rampStart, $rampEnd, _horizonPos);

  mixFactor = mix(_heightRamp, _horizonRamp, step(0.5, $rampMode));
}`,
  postMixGlsl: `{
  vec2 _guv2 = uv;
  _guv2.y = 1.0 - _guv2.y;
  float _mask2 = smoothstep($maskStart, 1.0, _guv2.y);
  float _intensity2 = _mask2 * _mask2;

  float _w1b = sin(st.x * $waveFreq - t * $waveSpeed + st.y * 0.8);
  float _w2b = sin(st.x * 3.2 + t * 0.18 + 1.4) * 0.7;
  float _w3b = sin(st.x * 8.0 - t * 0.30 - st.y * 1.2 + 2.8) * 0.4;
  float _w4b = sin(st.x * 1.8 + t * 0.12 + st.y * 0.5 + 4.1) * 0.5;
  float _waveb = (_w1b + _w2b + _w3b + _w4b) / 2.6;

  if ($rampMode > 0.5) {
    float _maskMotion = _waveb * $displacement * $rampMotion * 0.65;
    float _horizonMask = smoothstep($maskStart, 1.0, clamp(_guv2.y + _maskMotion, 0.0, 1.0));
    float _horizonIntensity = mix(_intensity2, _horizonMask * _horizonMask, clamp($rampMotion * 4.0, 0.0, 1.0));
    vec3 _horizonBase = colorRamp(0.0);
    vec3 _horizonColor = color / max($alpha, 0.001);
    color = mix(_horizonBase, _horizonColor, _horizonIntensity) * $alpha;
  }

  float _brightPulse = 0.5 + 0.5 * _waveb;
  float _brightnessBoost = 1.0 + _intensity2 * $brightness * _brightPulse;
  color *= mix(1.0, _brightnessBoost, _mask2);

  if ($breathEnabled > 0.5) {
    float _breath = smoothstep(-0.2, 0.5, _waveb);
    color += _intensity2 * $breathColor * _breath;
  }
}`,
};
