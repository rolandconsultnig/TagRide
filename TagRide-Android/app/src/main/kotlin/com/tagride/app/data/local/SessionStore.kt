package com.tagride.app.data.local

import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.google.gson.Gson
import com.tagride.app.data.remote.DriverDto
import com.tagride.app.data.remote.UserDto
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map

private val Context.sessionDataStore by preferencesDataStore(name = "tagride_session")

data class Session(
    val token: String,
    val user: UserDto? = null,
    val driver: DriverDto? = null,
    val role: String = "user",
) {
    val isDriver: Boolean
        get() = role == "driver"

    val displayName: String
        get() = if (isDriver) {
            driver?.fullname?.displayName.orEmpty()
        } else {
            user?.fullname?.displayName.orEmpty()
        }
}

class SessionStore(
    private val context: Context,
    private val gson: Gson,
) {
    private object Keys {
        val TOKEN = stringPreferencesKey("token")
        val USER = stringPreferencesKey("user")
        val DRIVER = stringPreferencesKey("driver")
        val LEGACY_CAPTAIN = stringPreferencesKey("captain")
        val ROLE = stringPreferencesKey("role")
    }

    val session: Flow<Session?> = context.sessionDataStore.data.map { prefs ->
        val token = prefs[Keys.TOKEN]
        val storedRole = prefs[Keys.ROLE] ?: "user"
        val role = if (storedRole == "captain") "driver" else storedRole
        if (token.isNullOrBlank()) {
            null
        } else if (role == "driver") {
            val driverJson = prefs[Keys.DRIVER] ?: prefs[Keys.LEGACY_CAPTAIN]
            if (driverJson.isNullOrBlank()) null
            else runCatching {
                Session(
                    token = token,
                    driver = gson.fromJson(driverJson, DriverDto::class.java),
                    role = "driver",
                )
            }.getOrNull()
        } else {
            val userJson = prefs[Keys.USER]
            if (userJson.isNullOrBlank()) null
            else runCatching {
                Session(
                    token = token,
                    user = gson.fromJson(userJson, UserDto::class.java),
                    role = "user",
                )
            }.getOrNull()
        }
    }

    suspend fun current(): Session? = session.first()

    suspend fun save(token: String, user: UserDto) {
        context.sessionDataStore.edit { prefs ->
            prefs[Keys.TOKEN] = token
            prefs[Keys.ROLE] = "user"
            prefs[Keys.USER] = gson.toJson(user)
            prefs.remove(Keys.DRIVER)
        }
    }

    suspend fun saveDriver(token: String, driver: DriverDto) {
        context.sessionDataStore.edit { prefs ->
            prefs[Keys.TOKEN] = token
            prefs[Keys.ROLE] = "driver"
            prefs[Keys.DRIVER] = gson.toJson(driver)
            prefs.remove(Keys.USER)
        }
    }

    suspend fun updateUser(user: UserDto) {
        context.sessionDataStore.edit { prefs ->
            if (!prefs[Keys.TOKEN].isNullOrBlank()) prefs[Keys.USER] = gson.toJson(user)
        }
    }

    suspend fun updateDriver(driver: DriverDto) {
        context.sessionDataStore.edit { prefs ->
            if (!prefs[Keys.TOKEN].isNullOrBlank()) prefs[Keys.DRIVER] = gson.toJson(driver)
        }
    }

    suspend fun clear() {
        context.sessionDataStore.edit { it.clear() }
    }
}
