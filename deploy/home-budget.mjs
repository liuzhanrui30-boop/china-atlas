// Measured on the plain Pages export with Node gzipSync defaults, without maps.
// Retain 2% for repeat builds, always bounded by the launch ceiling.
export const firstScriptBaseline = 292329;
export const firstScriptLimit = Math.min(420000, Math.floor(firstScriptBaseline * 102 / 100));
