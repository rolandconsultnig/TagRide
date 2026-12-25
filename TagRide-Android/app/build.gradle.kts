plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val configuredApiBaseUrl = project.findProperty("tagride.apiBaseUrl") as String?
val defaultApiBaseUrl = "https://tagride.online/"
val debugApiBaseUrl = configuredApiBaseUrl?.trim().orEmpty().ifEmpty { defaultApiBaseUrl }
val releaseApiBaseUrl = configuredApiBaseUrl?.trim().orEmpty().ifEmpty { defaultApiBaseUrl }
val configuredVersionCode =
    (project.findProperty("tagride.versionCode") as String?)?.toIntOrNull() ?: 26
val configuredVersionName =
    (project.findProperty("tagride.versionName") as String?)?.trim().orEmpty().ifEmpty { "2.15" }
val currencyCode =
    (project.findProperty("tagride.currencyCode") as String?)?.trim() ?: "NGN"
val localeTag =
    (project.findProperty("tagride.localeTag") as String?)?.trim() ?: "en-NG"

require(configuredVersionCode > 0) {
    "tagride.versionCode must be a positive integer"
}
require(currencyCode.matches(Regex("^[A-Z]{3}$"))) {
    "tagride.currencyCode must be a three-letter uppercase ISO currency code"
}
require(localeTag.matches(Regex("^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$"))) {
    "tagride.localeTag must be a valid BCP 47 locale tag"
}
require(debugApiBaseUrl.matches(Regex("^https?://[^\\s\"\\\\]+/?$"))) {
    "tagride.apiBaseUrl must be an absolute HTTP(S) URL without query or fragment"
}
android {
    namespace = "com.tagride.app"
    compileSdk = 34
    buildToolsVersion = "34.0.0"

    flavorDimensions += "role"
    productFlavors {
        create("passenger") {
            dimension = "role"
            resValue("string", "app_name", "TagRide Rider")
            buildConfigField("String", "APP_ROLE", "\"passenger\"")
            buildConfigField("String", "UPDATE_MANIFEST_URL", "\"https://tagride.online/downloads/rider.json\"")
        }
        create("driver") {
            dimension = "role"
            applicationIdSuffix = ".driver"
            resValue("string", "app_name", "TagRide Driver")
            buildConfigField("String", "APP_ROLE", "\"driver\"")
            buildConfigField("String", "UPDATE_MANIFEST_URL", "\"https://tagride.online/downloads/driver.json\"")
        }
    }

    defaultConfig {
        applicationId = "com.tagride.app"
        minSdk = 24
        targetSdk = 34
        versionCode = configuredVersionCode
        versionName = configuredVersionName

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        vectorDrawables {
            useSupportLibrary = true
        }

        buildConfigField("String", "API_BASE_URL", "\"$debugApiBaseUrl\"")
        buildConfigField("String", "CURRENCY_CODE", "\"$currencyCode\"")
        buildConfigField("String", "LOCALE_TAG", "\"$localeTag\"")
    }

    buildTypes {
        release {
            buildConfigField("String", "API_BASE_URL", "\"$releaseApiBaseUrl\"")
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_1_8
        targetCompatibility = JavaVersion.VERSION_1_8
    }
    kotlinOptions {
        jvmTarget = "1.8"
        freeCompilerArgs += "-opt-in=androidx.compose.material3.ExperimentalMaterial3Api"
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    composeOptions {
        kotlinCompilerExtensionVersion = "1.5.8"
    }
    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
            excludes += "/META-INF/INDEX.LIST"
        }
    }
}

tasks.matching { it.name == "assembleRelease" || it.name == "bundleRelease" }
    .configureEach {
        doFirst {
            if (!releaseApiBaseUrl.startsWith("https://")) {
                throw GradleException(
                    "Release builds require -Ptagride.apiBaseUrl=https://<production-api>"
                )
            }
        }
    }

dependencies {
    implementation("androidx.core:core-ktx:1.12.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.7.0")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.7.0")
    implementation("androidx.activity:activity-compose:1.8.2")
    implementation("androidx.fragment:fragment:1.6.1")
    implementation("androidx.annotation:annotation-experimental:1.4.1")
    implementation(platform("androidx.compose:compose-bom:2023.08.00"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    implementation("com.google.android.material:material:1.11.0")

    // ViewModel
    implementation("androidx.lifecycle:lifecycle-viewmodel-ktx:2.7.0")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.7.0")

    // Coroutines
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.7.3")

    // Networking
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("com.google.code.gson:gson:2.10.1")

    // Session storage
    implementation("androidx.datastore:datastore-preferences:1.0.0")

    // Location
    implementation("com.google.android.gms:play-services-location:21.2.0")

    // OpenStreetMap
    implementation("org.osmdroid:osmdroid-android:6.1.18")

    // Navigation Compose
    implementation("androidx.navigation:navigation-compose:2.7.7")

    testImplementation("junit:junit:4.13.2")
    androidTestImplementation("androidx.test.ext:junit:1.1.5")
    androidTestImplementation("androidx.test.espresso:espresso-core:3.5.1")
    androidTestImplementation(platform("androidx.compose:compose-bom:2023.08.00"))
    androidTestImplementation("androidx.compose.ui:ui-test-junit4")
    debugImplementation("androidx.compose.ui:ui-tooling")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
}
