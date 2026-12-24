import {requireOptionalNativeModule} from 'expo';
import type {PlayBilling} from './types';

export const billing=requireOptionalNativeModule<PlayBilling>('AtlasPlayBilling');
