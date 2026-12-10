# Yoto Studio for Android

The site (https://stud-yo.vercel.app) as an Android app: a Trusted Web Activity that opens it full screen,
with the site's icon, splash screen and notifications. Updates to the site reach the app on their own.

Build: `gradle bundleRelease` (needs the Android SDK, JDK 17+, and keystore.properties next to this file).
The site proves it owns the app at /.well-known/assetlinks.json, with the SHA-256 of the upload key and of
Google Play's app signing key (settings key 'android_sha256' in the database, comma-separated).
