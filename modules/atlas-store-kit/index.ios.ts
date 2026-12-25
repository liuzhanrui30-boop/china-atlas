import {requireOptionalNativeModule} from 'expo';
import type {StoreKit} from './types';

export const kit=requireOptionalNativeModule<StoreKit>('AtlasStoreKit');
export * as choices from '../../src/storePassChoice';
export {storeCountry} from './storeCountry';
