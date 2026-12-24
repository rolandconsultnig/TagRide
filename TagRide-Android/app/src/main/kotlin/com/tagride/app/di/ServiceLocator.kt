package com.tagride.app.di

import android.content.Context
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import com.google.android.gms.location.LocationServices
import com.google.gson.Gson
import com.google.gson.GsonBuilder
import com.tagride.app.BuildConfig
import com.tagride.app.data.local.SessionStore
import com.tagride.app.data.realtime.RideSocket
import com.tagride.app.data.remote.TagRideApi
import com.tagride.app.data.remote.RideDtoAdapterFactory
import com.tagride.app.data.repository.AuthRepository
import com.tagride.app.data.repository.DeliveryRepository
import com.tagride.app.data.repository.LocationRepository
import com.tagride.app.data.repository.RideRepository
import com.tagride.app.viewmodel.AccountViewModel
import com.tagride.app.viewmodel.AuthViewModel
import com.tagride.app.viewmodel.DeliveryViewModel
import com.tagride.app.viewmodel.HomeViewModel
import com.tagride.app.viewmodel.SupportViewModel
import okhttp3.OkHttpClient
import java.util.concurrent.TimeUnit

object ServiceLocator {
    private lateinit var gson: Gson
    private lateinit var api: TagRideApi
    private lateinit var sessionStore: SessionStore
    private lateinit var authRepository: AuthRepository
    private lateinit var rideRepository: RideRepository
    private lateinit var deliveryRepository: DeliveryRepository
    private lateinit var locationRepository: LocationRepository
    private lateinit var rideSocket: RideSocket

    val authViewModelFactory: ViewModelProvider.Factory = viewModelFactory {
        initializer { AuthViewModel(authRepository) }
    }

    val accountViewModelFactory: ViewModelProvider.Factory = viewModelFactory {
        initializer { AccountViewModel(authRepository) }
    }

    val supportViewModelFactory: ViewModelProvider.Factory = viewModelFactory {
        initializer { SupportViewModel(authRepository, rideRepository) }
    }

    val homeViewModelFactory: ViewModelProvider.Factory = viewModelFactory {
        initializer {
            HomeViewModel(authRepository, rideRepository, locationRepository, rideSocket)
        }
    }

    val deliveryViewModelFactory: ViewModelProvider.Factory = viewModelFactory {
        initializer {
            DeliveryViewModel(authRepository, deliveryRepository, locationRepository)
        }
    }

    val driverViewModelFactory: ViewModelProvider.Factory = viewModelFactory {
        initializer {
            com.tagride.app.viewmodel.DriverViewModel(authRepository, rideRepository, locationRepository, rideSocket)
        }
    }

    /** Accessors for components (e.g. the driver tracking service) outside Compose. */
    fun socket(): RideSocket {
        check(this::rideSocket.isInitialized) { "ServiceLocator.init() must be called first" }
        return rideSocket
    }

    fun sessions(): SessionStore {
        check(this::sessionStore.isInitialized) { "ServiceLocator.init() must be called first" }
        return sessionStore
    }

    fun init(context: Context) {
        if (this::api.isInitialized) return
        val appContext = context.applicationContext
        gson = GsonBuilder()
            .setLenient()
            .registerTypeAdapterFactory(RideDtoAdapterFactory())
            .create()
        val client = OkHttpClient.Builder()
            .connectTimeout(20, TimeUnit.SECONDS)
            .readTimeout(60, TimeUnit.SECONDS)
            .writeTimeout(60, TimeUnit.SECONDS)
            .build()
        api = TagRideApi(client, gson, BuildConfig.API_BASE_URL)
        sessionStore = SessionStore(appContext, gson)
        authRepository = AuthRepository(api, sessionStore)
        rideRepository = RideRepository(api)
        deliveryRepository = DeliveryRepository(api)
        locationRepository = LocationRepository(
            appContext,
            LocationServices.getFusedLocationProviderClient(appContext),
        )
        rideSocket = RideSocket(client, gson)
    }
}
