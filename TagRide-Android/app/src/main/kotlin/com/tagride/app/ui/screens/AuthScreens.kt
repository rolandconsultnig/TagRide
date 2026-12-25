package com.tagride.app.ui.screens

import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import com.tagride.app.BuildConfig
import com.tagride.app.R
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Phone
import com.tagride.app.ui.components.TagRideCard
import com.tagride.app.ui.components.TagRideHeroCard
import com.tagride.app.ui.components.TagRideRoleSwitch
import com.tagride.app.ui.components.TagRideSectionTitle
import com.tagride.app.ui.components.TagRideStatusPill
import com.tagride.app.ui.components.TagRideStatusTone
import com.tagride.app.ui.components.TagRideTextField
import com.tagride.app.viewmodel.AuthUiState

@Composable
fun LoginScreen(
    state: AuthUiState,
    onLogin: (String, String, Boolean) -> Unit,
    onToggleRole: (Boolean) -> Unit,
    onClearError: () -> Unit,
    onSignup: () -> Unit,
    onForgotPassword: () -> Unit = {},
    allowRoleSwitch: Boolean = true,
) {
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var passwordVisible by remember { mutableStateOf(false) }
    val isDriver = state.isDriverMode

    Surface(color = MaterialTheme.colorScheme.background, modifier = Modifier.fillMaxSize()) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 24.dp, vertical = 24.dp),
        ) {
            TagRideHeroCard(isDriver = isDriver)
            Spacer(Modifier.height(24.dp))
            Text(
                text = if (isDriver) "Ready for your next trip?" else "Where to next?",
                style = MaterialTheme.typography.headlineLarge,
                color = MaterialTheme.colorScheme.onBackground,
            )
            Spacer(Modifier.height(10.dp))
            Text(
                text = if (isDriver) {
                    "Sign in to manage requests, navigate trips and track your earnings."
                } else {
                    "Sign in to book a ride with clear pricing and live trip updates."
                },
                style = MaterialTheme.typography.bodyLarge,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Spacer(Modifier.height(28.dp))

            if (allowRoleSwitch) {
                TagRideRoleSwitch(isDriver = isDriver, onToggleRole = onToggleRole)
                Spacer(Modifier.height(20.dp))
            }

            TagRideCard {
                Column(modifier = Modifier.padding(20.dp)) {
                    TagRideTextField(
                        value = email,
                        onValueChange = {
                            email = it
                            onClearError()
                        },
                        label = "Phone number or Email",
                        placeholder = "08012345678 or you@example.com",
                        leadingIcon = {
                            Icon(
                                Icons.Filled.Phone,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Text),
                    )
                    Spacer(Modifier.height(18.dp))
                    TagRideTextField(
                        value = password,
                        onValueChange = {
                            password = it
                            onClearError()
                        },
                        label = "Password",
                        placeholder = "Enter your password",
                        visualTransformation = if (passwordVisible) {
                            VisualTransformation.None
                        } else {
                            PasswordVisualTransformation()
                        },
                        leadingIcon = {
                            Icon(
                                Icons.Filled.Lock,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                        trailingIcon = {
                            TextButton(onClick = { passwordVisible = !passwordVisible }) {
                                Text(if (passwordVisible) "Hide" else "Show")
                            }
                        },
                    )
                    Row(
                        horizontalArrangement = Arrangement.End,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        TextButton(
                            onClick = {
                                onClearError()
                                onForgotPassword()
                            },
                        ) {
                            Text("Forgot password?")
                        }
                    }
                    AuthError(state.error)
                }
            }

            Spacer(Modifier.height(20.dp))
            PrimaryButton(
                label = if (isDriver) "Sign in to Driver" else "Sign in",
                loading = state.loading,
                enabled = email.isNotBlank() && password.isNotBlank(),
                onClick = { onLogin(email, password, isDriver) },
            )
            Spacer(Modifier.height(12.dp))
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.Center,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(
                    text = if (isDriver) "New to TagRide Driver?" else "New to TagRide?",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                TextButton(
                    onClick = {
                        onClearError()
                        onSignup()
                    },
                ) {
                    Text(if (isDriver) "Apply to drive" else "Create account")
                }
            }
            Spacer(Modifier.height(20.dp))
            Text(
                text = "Secure access · Your personal details stay protected",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.align(Alignment.CenterHorizontally),
            )
        }
    }
}

@Composable
fun SignupScreen(
    state: AuthUiState,
    onRegisterUser: (String, String, String, String, String, String) -> Unit,
    onRegisterDriver: (String, String, String, String, String, String, String, Int, String, String, String) -> Unit,
    onRequestPhoneCode: (String, String, String) -> Unit,
    onVerifyPhoneCode: (String) -> Unit,
    onResetPhoneVerification: () -> Unit,
    onToggleRole: (Boolean) -> Unit,
    onClearError: () -> Unit,
    onBackToLogin: () -> Unit,
    allowRoleSwitch: Boolean = true,
) {
    var firstname by remember { mutableStateOf("") }
    var lastname by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var passwordVisible by remember { mutableStateOf(false) }
    var otp by remember { mutableStateOf("") }
    var otpChannel by remember { mutableStateOf("sms") }
    var vehicleColor by remember { mutableStateOf("") }
    var vehiclePlate by remember { mutableStateOf("") }
    var vehicleMakeModel by remember { mutableStateOf("") }
    var vehicleCapacity by remember { mutableStateOf("4") }
    var vehicleType by remember { mutableStateOf("car") }
    val isDriver = state.isDriverMode
    val phoneVerified = state.phoneVerificationToken != null

    Surface(color = MaterialTheme.colorScheme.background, modifier = Modifier.fillMaxSize()) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 16.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = onBackToLogin) {
                    Icon(
                        Icons.Filled.ArrowBack,
                        contentDescription = "Back to sign in",
                        tint = MaterialTheme.colorScheme.onBackground,
                    )
                }
                Spacer(Modifier.width(4.dp))
                Image(
                    painter = painterResource(
                    if (androidx.compose.foundation.isSystemInDarkTheme()) R.drawable.tagride_logo_white
                    else R.drawable.tagride_logo,
                ),
                    contentDescription = "TagRide",
                    modifier = Modifier.size(width = 132.dp, height = 40.dp),
                )
            }
            Spacer(Modifier.height(24.dp))
            Text(
                text = if (isDriver) "Drive with TagRide" else "Create your Rider account",
                style = MaterialTheme.typography.headlineLarge,
                color = MaterialTheme.colorScheme.onBackground,
            )
            Spacer(Modifier.height(8.dp))
            Text(
                text = if (isDriver) {
                    "Add your details and vehicle. Document checks continue after registration."
                } else {
                    "A verified phone number is required before your account is created."
                },
                style = MaterialTheme.typography.bodyLarge,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Spacer(Modifier.height(20.dp))
            TagRideHeroCard(
                isDriver = isDriver,
                compact = true,
                showLogo = false,
                caption = if (isDriver) "YOUR VEHICLE. YOUR BUSINESS." else "SAFE, VERIFIED JOURNEYS",
            )
            Spacer(Modifier.height(24.dp))

            if (allowRoleSwitch) {
                TagRideRoleSwitch(isDriver = isDriver, onToggleRole = onToggleRole)
                Spacer(Modifier.height(20.dp))
            }

            TagRideSectionTitle(
                title = "Your details",
                subtitle = "Use your legal name and verified phone number. Email is optional.",
            )
            Spacer(Modifier.height(12.dp))
            TagRideCard {
                Column(modifier = Modifier.padding(18.dp)) {
                    Row2(
                        first = {
                            TagRideTextField(
                                value = firstname,
                                onValueChange = { firstname = it; onClearError() },
                                label = "First name",
                            )
                        },
                        second = {
                            TagRideTextField(
                                value = lastname,
                                onValueChange = { lastname = it; onClearError() },
                                label = "Last name",
                            )
                        },
                    )
                    Spacer(Modifier.height(18.dp))
                    TagRideTextField(
                        value = email,
                        onValueChange = { email = it; onClearError() },
                        label = "Email address (optional)",
                        placeholder = "Optional — you@example.com",
                        leadingIcon = {
                            Icon(
                                Icons.Filled.Email,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                    )
                    Spacer(Modifier.height(18.dp))
                    TagRideTextField(
                        value = password,
                        onValueChange = { password = it; onClearError() },
                        label = "Create password",
                        placeholder = "Min 6 chars (letter, number & symbol)",
                        visualTransformation = if (passwordVisible) {
                            VisualTransformation.None
                        } else {
                            PasswordVisualTransformation()
                        },
                        leadingIcon = {
                            Icon(
                                Icons.Filled.Lock,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                        trailingIcon = {
                            TextButton(onClick = { passwordVisible = !passwordVisible }) {
                                Text(if (passwordVisible) "Hide" else "Show")
                            }
                        },
                    )
                }
            }

            Spacer(Modifier.height(24.dp))
            TagRideSectionTitle(
                title = "Account verification (SMS or Email OTP)",
                subtitle = "Choose whether to receive your 6-digit verification code by SMS or Email.",
            )
            Spacer(Modifier.height(12.dp))
            TagRideCard {
                Column(modifier = Modifier.padding(18.dp)) {
                    TagRideTextField(
                        value = phone,
                        onValueChange = {
                            val next = it.filterIndexed { index, char ->
                                char.isDigit() || (index == 0 && char == '+')
                            }.take(14)
                            if (next != phone) {
                                phone = next
                                otp = ""
                                onResetPhoneVerification()
                            }
                            onClearError()
                        },
                        label = "Nigerian phone number",
                        placeholder = "08012345678",
                        enabled = !state.loading && !phoneVerified,
                        leadingIcon = {
                            Icon(
                                Icons.Filled.Phone,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                    )
                    if (phoneVerified) {
                        Spacer(Modifier.height(16.dp))
                        Surface(
                            color = MaterialTheme.colorScheme.tertiaryContainer,
                            contentColor = MaterialTheme.colorScheme.onTertiaryContainer,
                            shape = RoundedCornerShape(14.dp),
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier.padding(14.dp),
                            ) {
                                Icon(Icons.Filled.CheckCircle, contentDescription = null)
                                Spacer(Modifier.width(10.dp))
                                Text(
                                    text = state.phoneVerificationMessage ?: "Phone number verified",
                                    style = MaterialTheme.typography.bodyMedium,
                                    fontWeight = FontWeight.SemiBold,
                                )
                            }
                        }
                    } else {
                        Spacer(Modifier.height(14.dp))
                        Text(
                            text = "Receive OTP via:",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Spacer(Modifier.height(6.dp))
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            FilterChip(
                                selected = otpChannel == "sms",
                                onClick = {
                                    otpChannel = "sms"
                                    onClearError()
                                },
                                label = { Text("SMS to Phone") },
                                colors = FilterChipDefaults.filterChipColors(
                                    containerColor = MaterialTheme.colorScheme.surfaceVariant,
                                    labelColor = MaterialTheme.colorScheme.onSurface,
                                    selectedContainerColor = com.tagride.app.ui.theme.DriverAccent,
                                    selectedLabelColor = Color.White,
                                ),
                                modifier = Modifier.weight(1f),
                            )
                            FilterChip(
                                selected = otpChannel == "email",
                                onClick = {
                                    otpChannel = "email"
                                    onClearError()
                                },
                                label = { Text("Email OTP") },
                                colors = FilterChipDefaults.filterChipColors(
                                    containerColor = MaterialTheme.colorScheme.surfaceVariant,
                                    labelColor = MaterialTheme.colorScheme.onSurface,
                                    selectedContainerColor = com.tagride.app.ui.theme.DriverAccent,
                                    selectedLabelColor = Color.White,
                                ),
                                modifier = Modifier.weight(1f),
                            )
                        }
                        if (state.phoneVerificationMessage != null) {
                            Spacer(Modifier.height(12.dp))
                            Text(
                                text = state.phoneVerificationMessage,
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        Spacer(Modifier.height(14.dp))
                        if (state.phoneChallengeId == null) {
                            PrimaryButton(
                                label = if (otpChannel == "email") {
                                    "Send code via Email"
                                } else {
                                    "Send code via SMS"
                                },
                                loading = state.loading,
                                enabled = phone.isNotBlank(),
                                onClick = { onRequestPhoneCode(phone, email, otpChannel) },
                            )
                        } else {
                            TagRideTextField(
                                value = otp,
                                onValueChange = {
                                    otp = it.filter(Char::isDigit).take(6)
                                    onClearError()
                                },
                                label = "6-digit verification code",
                                placeholder = "Enter code",
                                enabled = !state.loading,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                            )
                            Spacer(Modifier.height(14.dp))
                            PrimaryButton(
                                label = "Verify code",
                                loading = state.loading,
                                enabled = otp.length == 6,
                                onClick = { onVerifyPhoneCode(otp) },
                            )
                            TextButton(
                                onClick = {
                                    otp = ""
                                    onRequestPhoneCode(phone, email, otpChannel)
                                },
                                enabled = !state.loading && state.resendCountdownSeconds == 0,
                                modifier = Modifier.fillMaxWidth().height(48.dp),
                            ) {
                                val viaLabel = if (otpChannel == "email") "Email" else "SMS"
                                Text(
                                    if (state.resendCountdownSeconds > 0) {
                                        "Resend via $viaLabel in ${state.resendCountdownSeconds}s"
                                    } else {
                                        "Resend code via $viaLabel"
                                    },
                                )
                            }
                        }
                    }
                }
            }

            if (isDriver) {
                Spacer(Modifier.height(24.dp))
                TagRideSectionTitle(
                    title = "Vehicle details",
                    subtitle = "Enter the vehicle you will bring for inspection.",
                )
                Spacer(Modifier.height(12.dp))
                TagRideCard {
                    Column(modifier = Modifier.padding(18.dp)) {
                        Text(
                            "Vehicle type",
                            style = MaterialTheme.typography.labelLarge,
                            color = MaterialTheme.colorScheme.onSurface,
                        )
                        Spacer(Modifier.height(10.dp))
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier.horizontalScroll(rememberScrollState()),
                        ) {
                            listOf("car" to "Car", "auto" to "Auto", "bike" to "Motorcycle").forEach { (type, label) ->
                                FilterChip(
                                    selected = vehicleType == type,
                                    onClick = { vehicleType = type },
                                    label = { Text(label) },
                                    colors = FilterChipDefaults.filterChipColors(
                                        containerColor = MaterialTheme.colorScheme.surfaceVariant,
                                        labelColor = MaterialTheme.colorScheme.onSurface,
                                        selectedContainerColor = com.tagride.app.ui.theme.DriverAccent,
                                        selectedLabelColor = Color.White,
                                    ),
                                )
                            }
                        }
                        Spacer(Modifier.height(18.dp))
                        TagRideTextField(
                            value = vehicleMakeModel,
                            onValueChange = { vehicleMakeModel = it; onClearError() },
                            label = "Car / Vehicle make & model",
                            placeholder = "e.g. Toyota Corolla, Honda Accord, Bajaj Boxer",
                        )
                        Spacer(Modifier.height(18.dp))
                        Row2(
                            first = {
                                TagRideTextField(
                                    value = vehicleColor,
                                    onValueChange = { vehicleColor = it; onClearError() },
                                    label = "Color",
                                )
                            },
                            second = {
                                TagRideTextField(
                                    value = vehiclePlate,
                                    onValueChange = { vehiclePlate = it; onClearError() },
                                    label = "License plate",
                                )
                            },
                        )
                        Spacer(Modifier.height(18.dp))
                        TagRideTextField(
                            value = vehicleCapacity,
                            onValueChange = {
                                vehicleCapacity = it.filter(Char::isDigit).take(2)
                                onClearError()
                            },
                            label = "Passenger capacity",
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        )
                    }
                }
            }

            AuthError(state.error)
            Spacer(Modifier.height(24.dp))
            PrimaryButton(
                label = if (isDriver) "Create Driver account" else "Create Rider account",
                loading = state.loading,
                enabled = phoneVerified,
                onClick = {
                    val verificationToken = state.phoneVerificationToken ?: return@PrimaryButton
                    if (isDriver) {
                        onRegisterDriver(
                            firstname,
                            lastname,
                            email,
                            phone,
                            password,
                            vehicleColor,
                            vehiclePlate,
                            vehicleCapacity.toIntOrNull() ?: 4,
                            vehicleType,
                            verificationToken,
                            vehicleMakeModel,
                        )
                    } else {
                        onRegisterUser(firstname, lastname, email, phone, password, verificationToken)
                    }
                },
            )
            if (!phoneVerified) {
                Spacer(Modifier.height(8.dp))
                Text(
                    text = "Verify your phone number above to continue.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.align(Alignment.CenterHorizontally),
                )
            }
            Spacer(Modifier.height(8.dp))
            TextButton(
                onClick = {
                    onClearError()
                    onBackToLogin()
                },
                modifier = Modifier.fillMaxWidth().height(48.dp),
            ) {
                Text("Already have an account? Sign in")
            }
            Spacer(Modifier.height(12.dp))
        }
    }
}

@Composable
private fun AuthError(message: String?) {
    if (message == null) return
    Spacer(Modifier.height(16.dp))
    Surface(
        color = MaterialTheme.colorScheme.errorContainer,
        contentColor = MaterialTheme.colorScheme.onErrorContainer,
        shape = RoundedCornerShape(14.dp),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Text(
            text = message,
            style = MaterialTheme.typography.bodyMedium,
            modifier = Modifier.padding(14.dp),
        )
    }
}

@Composable
fun PrimaryButton(
    label: String,
    loading: Boolean,
    enabled: Boolean = true,
    onClick: () -> Unit,
) {
    val driver = BuildConfig.APP_ROLE == "driver"
    val container = if (driver) {
        com.tagride.app.ui.theme.DriverAccent
    } else {
        com.tagride.app.ui.theme.BrandMaroon
    }
    val content = Color.White
    Button(
        onClick = onClick,
        enabled = enabled && !loading,
        colors = ButtonDefaults.buttonColors(
            containerColor = container,
            contentColor = content,
            disabledContainerColor = MaterialTheme.colorScheme.surfaceVariant,
            disabledContentColor = MaterialTheme.colorScheme.onSurfaceVariant,
        ),
        shape = RoundedCornerShape(14.dp),
        elevation = ButtonDefaults.buttonElevation(defaultElevation = 0.dp, pressedElevation = 1.dp),
        modifier = Modifier.fillMaxWidth().height(56.dp),
    ) {
        if (loading) {
            CircularProgressIndicator(color = content, strokeWidth = 2.dp, modifier = Modifier.size(22.dp))
        } else {
            Text(label, style = MaterialTheme.typography.labelLarge, color = if (enabled) content else MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
fun Row2(first: @Composable () -> Unit, second: @Composable () -> Unit) {
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth()) {
        Box(Modifier.weight(1f)) { first() }
        Box(Modifier.weight(1f)) { second() }
    }
}
