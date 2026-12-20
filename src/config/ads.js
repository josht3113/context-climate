// Site-wide ad switch.
//   false → the AdSense loader is never requested and no ad slots render
//           (hub rails and inline breaks), so no page contacts the ad network.
//   true  → main.jsx injects the AdSense loader and AdUnit / AdRails render.
// Flip this one line and redeploy to turn ads back on. ads.txt stays in public/.
export const ADS_ENABLED = false

// AdSense publisher ID — used by the loader in main.jsx and by AdUnit.
export const AD_CLIENT = 'ca-pub-7204677737254346'
