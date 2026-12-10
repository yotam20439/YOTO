import java.util.Properties

plugins { id("com.android.application") }

// The site this app opens, full screen (a Trusted Web Activity): change it here if the site moves.
val siteHost = "stud-yo.vercel.app"
val startUrl = "https://$siteHost/home?from=android"

// Signing: keystore.properties next to this folder (kept out of git) holds the upload key's path and passwords.
val keyProps = Properties().apply {
    val f = rootProject.file("keystore.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}

android {
    namespace = "app.studyo.twa"
    compileSdk = 36

    defaultConfig {
        applicationId = "app.studyo.twa"
        minSdk = 23
        targetSdk = 36
        versionCode = 1
        versionName = "1.0"
        manifestPlaceholders["hostName"] = siteHost
        manifestPlaceholders["defaultUrl"] = startUrl
        resValue("string", "app_name", "Yoto Studio")
        resValue("string", "asset_statements", """[{ "relation": ["delegate_permission/common.handle_all_urls"], "target": { "namespace": "web", "site": "https://$siteHost" } }]""")
    }

    signingConfigs {
        if (keyProps.getProperty("storeFile") != null) create("upload") {
            storeFile = rootProject.file(keyProps.getProperty("storeFile"))
            storePassword = keyProps.getProperty("storePassword")
            keyAlias = keyProps.getProperty("keyAlias")
            keyPassword = keyProps.getProperty("keyPassword")
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfigs.findByName("upload")?.let { signingConfig = it }
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("com.google.androidbrowserhelper:androidbrowserhelper:2.6.2")
}
