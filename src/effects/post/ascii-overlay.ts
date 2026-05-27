import type { EffectBlock } from '../../types';

export const asciiOverlayEffect: EffectBlock = {
  id: 'ascii-overlay',
  name: 'ASCII Overlay',
  description: 'Typographic character grid revealed by bright areas',
  category: 'post',
  order: 265,
  requiredUtils: [],
  params: [
    {
      id: 'glyphSet',
      label: 'Glyph Set',
      type: 'select',
      defaultValue: 0,
      options: [
        { label: 'Minimal', value: 0 },
        { label: 'Technical', value: 1 },
        { label: 'Numeric', value: 2 },
        { label: 'Symbols', value: 3 },
        { label: 'Lovable', value: 4 },
      ],
      uniformName: '',
      glslDefault: '0.0',
      group: 'effects',
    },
    {
      id: 'cellSize',
      label: 'Cell Size',
      type: 'float',
      defaultValue: 14,
      min: 6,
      max: 40,
      step: 1,
      uniformName: '',
      glslDefault: '14.0',
      group: 'effects',
    },
    {
      id: 'padding',
      label: 'Padding',
      type: 'float',
      defaultValue: 0.25,
      min: 0,
      max: 1.2,
      step: 0.01,
      uniformName: '',
      glslDefault: '0.25',
      group: 'effects',
    },
    {
      id: 'threshold',
      label: 'Threshold',
      type: 'float',
      defaultValue: 0.3,
      min: 0.0,
      max: 0.8,
      step: 0.01,
      uniformName: '',
      glslDefault: '0.3',
      group: 'effects',
    },
    {
      id: 'contrast',
      label: 'Contrast',
      type: 'float',
      defaultValue: 1.35,
      min: 0.5,
      max: 4.0,
      step: 0.05,
      uniformName: '',
      glslDefault: '1.35',
      group: 'effects',
    },
    {
      id: 'opacity',
      label: 'Ink',
      type: 'float',
      defaultValue: 0.6,
      min: 0.0,
      max: 1.0,
      step: 0.01,
      uniformName: '',
      glslDefault: '0.6',
      group: 'effects',
    },
    {
      id: 'overlayColor',
      label: 'Color',
      type: 'color',
      defaultValue: '#ffffff',
      uniformName: '',
      glslDefault: 'vec3(1.0)',
      group: 'effects',
    },
    {
      id: 'sharpness',
      label: 'Sharpness',
      type: 'float',
      defaultValue: 0.5,
      min: 0.0,
      max: 1.0,
      step: 0.01,
      uniformName: '',
      glslDefault: '0.5',
      group: 'effects',
    },
    {
      id: 'colorMode',
      label: 'Color Mode',
      type: 'select',
      defaultValue: 0,
      options: [
        { label: 'Solid', value: 0 },
        { label: 'Source', value: 1 },
      ],
      uniformName: '',
      glslDefault: '0.0',
      group: 'effects',
    },
    {
      id: 'blendMode',
      label: 'Blend',
      type: 'select',
      defaultValue: 0,
      options: [
        { label: 'Screen', value: 0 },
        { label: 'Add', value: 1 },
        { label: 'Tint', value: 2 },
      ],
      uniformName: '',
      glslDefault: '0.0',
      group: 'effects',
    },
    {
      id: 'animate',
      label: 'Animate',
      type: 'bool',
      defaultValue: 0,
      uniformName: '',
      glslDefault: '0.0',
      group: 'effects',
    },
  ],
  glslBody: `{
  float _cs = $cellSize;
  float _gap = $padding * _cs;
  float _totalCs = max(_cs + _gap, 1.0);
  vec2 _cell = floor(gl_FragCoord.xy / _totalCs);
  vec2 _cellPx = mod(gl_FragCoord.xy, _totalCs);
  float _halfGap = _gap * 0.5;
  float _inGlyph = step(_halfGap, _cellPx.x) * step(_halfGap, _cellPx.y)
                 * step(_cellPx.x, _halfGap + _cs) * step(_cellPx.y, _halfGap + _cs);
  vec2 _innerUv = clamp((_cellPx - _halfGap) / _cs, 0.0, 1.0);

  // Luminance of underlying color
  float _luma = dot(color, vec3(0.299, 0.587, 0.114));

  // Per-cell hashes for deterministic character selection and optional flicker.
  float _cellHash = fract(sin(dot(_cell, vec2(127.1, 311.7))) * 43758.5453);
  float _tick = floor(t * 5.0 + _cellHash * 7.0);
  float _animHash = fract(sin(dot(_cell + vec2(_tick * 0.37, _tick * 0.73), vec2(43.37, 17.89))) * 12345.6789);
  float _glyphHash = mix(_cellHash, _animHash, step(0.5, $animate));

  // Animation shifts the luminance band slightly, not the grid itself.
  float _bandOffset = 0.0;
  if ($animate > 0.5) {
    _bandOffset = (_glyphHash - 0.5) * 0.18;
  }

  float _tone = clamp((_luma + _bandOffset - $threshold) * $contrast + $threshold, 0.0, 1.0);

  // Stage 1: choose real bitmap glyphs based on luminance and glyph set.
  float _band = floor(clamp(_tone, 0.0, 0.999) * 10.0);
  float _glyphSet = $glyphSet;
  float _ci = 21.0;

  if (_glyphSet < 0.5) {
    // Minimal: sparse to dense marks.
    if      (_band < 1.0) _ci = 1.0;   // 1
    else if (_band < 3.0) _ci = 24.0;  // !
    else if (_band < 5.0) _ci = 21.0;  // +
    else if (_band < 7.0) _ci = 19.0;  // X
    else if (_band < 9.0) _ci = 10.0;  // A
    else                  _ci = 22.0;  // #
  } else if (_glyphSet < 1.5) {
    // Technical: stable pseudo-random letters/symbols, biased by brightness.
    float _pick = floor(_glyphHash * 8.0);
    if      (_pick < 1.0) _ci = 0.0;
    else if (_pick < 2.0) _ci = 1.0;
    else if (_pick < 3.0) _ci = 10.0;
    else if (_pick < 4.0) _ci = 11.0;
    else if (_pick < 5.0) _ci = 12.0;
    else if (_pick < 6.0) _ci = 15.0;
    else if (_pick < 7.0) _ci = 19.0;
    else                  _ci = mix(21.0, 22.0, step(7.0, _band));
  } else if (_glyphSet < 2.5) {
    // Numeric: scrolling readout feel.
    _ci = floor(_glyphHash * 10.0);
  } else if (_glyphSet < 3.5) {
    // Symbols: + # * !
    float _pick = floor(_glyphHash * 4.0);
    _ci = 21.0 + _pick;
  } else {
    // Lovable: repeating L O V A B L E wordmark texture.
    float _wordOffset = floor(t * 2.0) * step(0.5, $animate);
    float _rowOffset = mod(_cell.y, 2.0) * 3.0;
    float _letter = mod(_cell.x + _rowOffset + _wordOffset, 7.0);
    if      (_letter < 1.0) _ci = 14.0; // L
    else if (_letter < 2.0) _ci = 26.0; // O
    else if (_letter < 3.0) _ci = 27.0; // V
    else if (_letter < 4.0) _ci = 10.0; // A
    else if (_letter < 5.0) _ci = 25.0; // B
    else if (_letter < 6.0) _ci = 14.0; // L
    else                    _ci = 11.0; // E
  }

  // Character bitmaps (4x5, encoded as 20-bit highp floats)
  // 0-9, A E F H L N P S T X Z, + # * !, B O V
  highp float _bm = 432534.0;
  if      (_ci < 1.0)  _bm = 432534.0;
  else if (_ci < 2.0)  _bm = 312399.0;
  else if (_ci < 3.0)  _bm = 430671.0;
  else if (_ci < 4.0)  _bm = 988703.0;
  else if (_ci < 5.0)  _bm = 630545.0;
  else if (_ci < 6.0)  _bm = 1019422.0;
  else if (_ci < 7.0)  _bm = 429718.0;
  else if (_ci < 8.0)  _bm = 987716.0;
  else if (_ci < 9.0)  _bm = 431766.0;
  else if (_ci < 10.0) _bm = 431894.0;
  else if (_ci < 11.0) _bm = 434073.0;
  else if (_ci < 12.0) _bm = 1019535.0;
  else if (_ci < 13.0) _bm = 1019528.0;
  else if (_ci < 14.0) _bm = 630681.0;
  else if (_ci < 15.0) _bm = 559247.0;
  else if (_ci < 16.0) _bm = 647097.0;
  else if (_ci < 17.0) _bm = 958088.0;
  else if (_ci < 18.0) _bm = 493086.0;
  else if (_ci < 19.0) _bm = 1000516.0;
  else if (_ci < 20.0) _bm = 628377.0;
  else if (_ci < 21.0) _bm = 988815.0;
  else if (_ci < 22.0) _bm = 20288.0;
  else if (_ci < 23.0) _bm = 390645.0;
  else if (_ci < 24.0) _bm = 618345.0;
  else if (_ci < 25.0) _bm = 419334.0;
  else if (_ci < 26.0) _bm = 958110.0;
  else if (_ci < 27.0) _bm = 432534.0;
  else                  _bm = 629094.0;

  float _col = min(floor(_innerUv.x * 4.0), 3.0);
  float _row = min(floor((1.0 - _innerUv.y) * 5.0), 4.0);
  highp float _bi = (4.0 - _row) * 4.0 + (3.0 - _col);
  float _bit = step(0.5, mod(floor(_bm / exp2(_bi)), 2.0));
  vec2 _pf = fract(vec2(_innerUv.x * 4.0, (1.0 - _innerUv.y) * 5.0));

  // Sharpness 0 = softer pixel edges, 1 = crisp bitmap cells.
  float _edge = mix(0.28, 0.02, $sharpness);
  float _edgeX = smoothstep(0.0, _edge, _pf.x) * smoothstep(0.0, _edge, 1.0 - _pf.x);
  float _edgeY = smoothstep(0.0, _edge, _pf.y) * smoothstep(0.0, _edge, 1.0 - _pf.y);
  float _charMask = _bit * mix(_edgeX * _edgeY, 1.0, $sharpness);

  // Stage 2: Reveal mask — characters only visible in bright regions
  float _softEdge = mix(0.16, 0.035, $sharpness);
  float _reveal = smoothstep($threshold - _softEdge, $threshold + _softEdge, _tone);
  float _ink = _charMask * _inGlyph * _reveal * $opacity;

  vec3 _sourceTint = color / max(_luma, 0.001);
  _sourceTint = min(_sourceTint * 0.75, vec3(1.0));
  vec3 _inkColor = mix($overlayColor, _sourceTint, step(0.5, $colorMode));

  vec3 _screen = 1.0 - (1.0 - color) * (1.0 - _inkColor * _ink);
  vec3 _add = color + _inkColor * _ink;
  vec3 _tint = mix(color, _inkColor, _ink);

  if ($blendMode < 0.5) {
    color = _screen;
  } else if ($blendMode < 1.5) {
    color = _add;
  } else {
    color = _tint;
  }
}`,
};
