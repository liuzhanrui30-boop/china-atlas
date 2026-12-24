import type {PlayBilling} from './types';

// No native dependency or checkout on web and iOS.
export const billing:PlayBilling|null=null;
