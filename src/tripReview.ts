// Web and unsupported platforms do not start a device clock or request a rating.
export function useTripReview(_blocked:boolean) { return (_finished=true) => {}; }
