import type { EffectBlock } from '../../types';

export const diffuseBlurEffect: EffectBlock = {
  id: 'diffuse-blur',
  name: 'Diffuse Blur',
  description: 'Clean multi-sample blur without grain or distortion',
  category: 'post',
  order: 205,
  requiredUtils: [],
  params: [
    {
      id: 'amount',
      label: 'Radius',
      type: 'float',
      defaultValue: 0.025,
      min: 0,
      max: 0.14,
      step: 0.002,
      uniformName: '',
      glslDefault: '0.025',
      group: 'effects',
    },
  ],
  postProcessKind: 'scene-blur',
  glslBody: '',
};
