// Database key for an app. The two stores share one Game table with a unique appId, and many apps
// use the same ID in both stores (TikTok, Minecraft, PUBG...), so iOS rows are stored as
// "ios:<bundleId>" and Google Play rows as the bare package name.
export const IOS_PREFIX = 'ios:';
export const iosKey = (bundleId) => (String(bundleId).startsWith(IOS_PREFIX) ? String(bundleId) : IOS_PREFIX + bundleId);
export const bareAppId = (appId) => String(appId || '').replace(/^ios:/, '');
