// Public cloud limit per account, reset at UTC midnight. One agent turn may
// call the model several times. The service-wide cap is enforced separately.
export const dailyModelCalls=20;
