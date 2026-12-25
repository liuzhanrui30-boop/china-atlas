import {day} from './access.mjs';

export const agencyLifetime=90*day, supportLifetime=30*day;
export const liveFeedback="created>? AND (category='agency' OR created>?)";
export const cutoffs=now=>[now-agencyLifetime,now-supportLifetime];
