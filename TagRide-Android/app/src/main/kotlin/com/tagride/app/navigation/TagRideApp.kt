package com.tagride.app.navigation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.tagride.app.BuildConfig
import com.tagride.app.di.ServiceLocator
import com.tagride.app.ui.screens.DriverDocumentsScreen
import com.tagride.app.ui.screens.DriverHomeScreen
import com.tagride.app.ui.screens.ForgotPasswordScreen
import com.tagride.app.ui.screens.HomeScreen
import com.tagride.app.ui.screens.LoginScreen
import com.tagride.app.ui.screens.ProfileScreen
import com.tagride.app.ui.screens.SignupScreen
import com.tagride.app.ui.screens.SplashScreen
import com.tagride.app.ui.screens.SupportCentreScreen
import com.tagride.app.viewmodel.AccountViewModel
import com.tagride.app.viewmodel.AuthViewModel
import com.tagride.app.viewmodel.SupportViewModel

@Composable
fun TagRideApp(
    authViewModel: AuthViewModel = viewModel(factory = ServiceLocator.authViewModelFactory),
) {
    val navController = rememberNavController()
    val authState by authViewModel.state.collectAsStateWithLifecycle()

    LaunchedEffect(authState.initialized, authState.session) {
        if (!authState.initialized) return@LaunchedEffect
        val route = navController.currentBackStackEntry?.destination?.route ?: return@LaunchedEffect

        when {
            authState.session == null && route in setOf(
                "splash", "home", "driver_home", "profile", "documents", "support?rideId={rideId}",
            ) -> {
                navController.navigate("login") {
                    popUpTo(navController.graph.startDestinationId) { inclusive = true }
                    launchSingleTop = true
                }
            }
            authState.session != null && route in setOf("splash", "login", "signup") -> {
                val destination = if (BuildConfig.APP_ROLE == "driver") "driver_home" else "home"
                navController.navigate(destination) {
                    popUpTo(navController.graph.startDestinationId) { inclusive = true }
                    launchSingleTop = true
                }
            }
        }
    }

    NavHost(navController = navController, startDestination = "splash") {
        composable("splash") { SplashScreen() }

        composable("login") {
            LoginScreen(
                state = authState,
                onLogin = authViewModel::login,
                onToggleRole = authViewModel::toggleRole,
                onClearError = authViewModel::clearError,
                onSignup = { navController.navigate("signup") },
                onForgotPassword = { navController.navigate("forgot_password") },
                allowRoleSwitch = false,
            )
        }

        composable("signup") {
            SignupScreen(
                state = authState,
                onRegisterUser = authViewModel::register,
                onRegisterDriver = authViewModel::registerDriver,
                onRequestPhoneCode = { phone, email, channel ->
                    authViewModel.requestPhoneCode(phone, email, channel)
                },
                onVerifyPhoneCode = authViewModel::verifyPhoneCode,
                onResetPhoneVerification = authViewModel::resetPhoneVerification,
                onToggleRole = authViewModel::toggleRole,
                onClearError = authViewModel::clearError,
                onBackToLogin = { navController.popBackStack() },
                allowRoleSwitch = false,
            )
        }

        composable("forgot_password") {
            val accountViewModel: AccountViewModel = viewModel(
                factory = ServiceLocator.accountViewModelFactory,
            )
            ForgotPasswordScreen(
                viewModel = accountViewModel,
                userType = if (BuildConfig.APP_ROLE == "driver") "driver" else "user",
                onBackToLogin = { navController.popBackStack() },
            )
        }

        composable("profile") {
            val accountViewModel: AccountViewModel = viewModel(
                factory = ServiceLocator.accountViewModelFactory,
            )
            ProfileScreen(
                viewModel = accountViewModel,
                onBack = { navController.popBackStack() },
                onOpenDocuments = { navController.navigate("documents") },
                onOpenSupport = { navController.navigate("support") },
            )
        }

        composable("documents") {
            val accountViewModel: AccountViewModel = viewModel(
                factory = ServiceLocator.accountViewModelFactory,
            )
            DriverDocumentsScreen(
                viewModel = accountViewModel,
                onBack = { navController.popBackStack() },
            )
        }

        composable(
            route = "support?rideId={rideId}",
            arguments = listOf(
                navArgument("rideId") {
                    nullable = true
                    defaultValue = null
                },
            ),
        ) { backStackEntry ->
            val supportViewModel: SupportViewModel = viewModel(
                factory = ServiceLocator.supportViewModelFactory,
            )
            SupportCentreScreen(
                viewModel = supportViewModel,
                relatedRideId = backStackEntry.arguments?.getString("rideId"),
                onBack = { navController.popBackStack() },
            )
        }

        composable("home") {
            HomeScreen(
                onSignedOut = authViewModel::signedOut,
                onOpenProfile = { navController.navigate("profile") },
            )
        }

        composable("driver_home") {
            DriverHomeScreen(
                onSignedOut = authViewModel::signedOut,
                onOpenProfile = { navController.navigate("profile") },
                onOpenDocuments = { navController.navigate("documents") },
                onOpenSupport = { navController.navigate("support") },
            )
        }
    }
}
