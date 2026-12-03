plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val appBaseUrl = (project.findProperty("APP_BASE_URL") as String?)
    ?: System.getenv("APP_BASE_URL")
    ?: "https://ais-pre-642jzvhk4w6jjjdx7l3fkx-30257113714.asia-southeast1.run.app"

android {
    namespace = "com.kochappimovies.app"
    compileSdk = 35

    defaultConfig {
        minSdk = 24
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"

        buildConfigField("String", "APP_BASE_URL", "\"${appBaseUrl.trimEnd('/')}\"")
    }

    flavorDimensions += "edition"
    productFlavors {
        create("tv") {
            dimension = "edition"
            applicationId = "com.kochappimovies.tv"
            resValue("string", "app_name", "KochappiMovies TV")
            buildConfigField("String", "START_PATH", "\"/tv\"")
            buildConfigField("boolean", "IS_TV", "true")
        }
        create("mobile") {
            dimension = "edition"
            applicationId = "com.kochappimovies.mobile"
            resValue("string", "app_name", "KochappiMovies")
            buildConfigField("String", "START_PATH", "\"/mobile\"")
            buildConfigField("boolean", "IS_TV", "false")
        }
    }

    signingConfigs {
        create("release") {
            val keystorePath = System.getenv("ANDROID_KEYSTORE_PATH") ?: "release.keystore"
            val keystoreFile = file(keystorePath)
            if (keystoreFile.exists()) {
                storeFile = keystoreFile
                storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD") ?: "kochappi2026"
                keyAlias = System.getenv("ANDROID_KEY_ALIAS") ?: "kochappi"
                keyPassword = System.getenv("ANDROID_KEY_PASSWORD") ?: "kochappi2026"
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            isShrinkResources = false
            val releaseKey = signingConfigs.getByName("release")
            signingConfig = if (releaseKey.storeFile?.exists() == true) {
                releaseKey
            } else {
                signingConfigs.getByName("debug")
            }
        }
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.webkit:webkit:1.12.1")
}
