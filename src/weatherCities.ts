import type { CityId } from './catalog';
import { addedCenters } from './moreCities';
export const centers:Record<CityId,[number,number]>={
 beijing:[39.9,116.4],xian:[34.26,108.94],shanghai:[31.23,121.47],suzhou:[31.3,120.59],hangzhou:[30.27,120.15],
 chengdu:[30.57,104.07],chongqing:[29.56,106.55],guilin:[25.27,110.29],zhangjiajie:[29.12,110.48],lijiang:[26.87,100.23],
 guangzhou:[23.13,113.26],shenzhen:[22.54,114.06],hongkong:[22.32,114.17],nanjing:[32.06,118.8],xiamen:[24.48,118.09],
 harbin:[45.8,126.53],dunhuang:[40.14,94.66],urumqi:[43.83,87.62],
 ...addedCenters,
};
