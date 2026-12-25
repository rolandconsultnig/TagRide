package com.tagride.app.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.tagride.app.ui.components.tagRideTextFieldColors
import com.tagride.app.ui.theme.BrandMaroon
import com.tagride.app.ui.theme.readableBrand
import com.tagride.app.ui.theme.readableMuted
import com.tagride.app.ui.theme.readableSuccess
import com.tagride.app.ui.theme.softSuccessContainer
import com.tagride.app.viewmodel.AccountViewModel

/**
 * Two-step password recovery: request a reset email, then paste the token from
 * that email together with a new password.
 */
@Composable
fun ForgotPasswordScreen(
    viewModel: AccountViewModel,
    userType: String,
    onBackToLogin: () -> Unit,
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val snackbarHostState = remember { SnackbarHostState() }

    var email by remember { mutableStateOf("") }
    var token by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var confirm by remember { mutableStateOf("") }
    var passwordVisible by remember { mutableStateOf(false) }

    LaunchedEffect(state.passwordResetDone) {
        if (state.passwordResetDone) onBackToLogin()
    }
    LaunchedEffect(state.error) {
        state.error?.let {
            snackbarHostState.showSnackbar(it)
            viewModel.clearError()
        }
    }

    Scaffold(
        snackbarHost = { SnackbarHost(snackbarHostState) },
        topBar = { AccountTopBar(title = "Reset password", onBack = onBackToLogin) },
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 24.dp, vertical = 24.dp),
        ) {
            Text(
                text = "Step 1 — Send the reset email",
                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
            )
            Spacer(Modifier.height(8.dp))
            OutlinedTextField(
                value = email,
                onValueChange = { email = it },
                label = { Text("Account email") },
                singleLine = true,
                enabled = !state.resetEmailSent,
                colors = tagRideTextFieldColors(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                modifier = Modifier.fillMaxWidth(),
            )
            Spacer(Modifier.height(10.dp))
            PrimaryButton(
                label = if (state.resetEmailSent) "Reset email sent" else "Send reset link",
                loading = state.loading && !state.resetEmailSent,
                enabled = !state.resetEmailSent,
                onClick = { viewModel.requestPasswordReset(email, userType) },
            )

            if (state.resetEmailSent) {
                Spacer(Modifier.height(8.dp))
                Text(
                    text = state.message
                        ?: "If an account with that email exists, a password reset link has been sent.",
                    color = readableSuccess(),
                    style = MaterialTheme.typography.bodyMedium,
                )
                Spacer(Modifier.height(24.dp))
                Text(
                    text = "Step 2 — Choose a new password",
                    style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                )
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(
                    value = token,
                    onValueChange = { token = it },
                    label = { Text("Reset token from email") },
                    singleLine = true,
                    colors = tagRideTextFieldColors(),
                    modifier = Modifier.fillMaxWidth(),
                )
                Spacer(Modifier.height(10.dp))
                OutlinedTextField(
                    value = password,
                    onValueChange = { password = it },
                    label = { Text("New password (min 6 chars, letter, number & symbol)") },
                    singleLine = true,
                    colors = tagRideTextFieldColors(),
                    visualTransformation = if (passwordVisible) {
                        VisualTransformation.None
                    } else {
                        PasswordVisualTransformation()
                    },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                    trailingIcon = {
                        TextButton(onClick = { passwordVisible = !passwordVisible }) {
                            Text(if (passwordVisible) "Hide" else "Show")
                        }
                    },
                    modifier = Modifier.fillMaxWidth(),
                )
                Spacer(Modifier.height(10.dp))
                OutlinedTextField(
                    value = confirm,
                    onValueChange = { confirm = it },
                    label = { Text("Confirm new password") },
                    singleLine = true,
                    colors = tagRideTextFieldColors(),
                    visualTransformation = PasswordVisualTransformation(),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                    modifier = Modifier.fillMaxWidth(),
                )
                Spacer(Modifier.height(16.dp))
                PrimaryButton(
                    label = "Reset password",
                    loading = state.loading,
                    onClick = { viewModel.resetPassword(token, password, confirm, userType) },
                )
            }
        }
    }
}

/**
 * Profile view/edit for both roles, plus the email-verification flow.
 */
@Composable
fun ProfileScreen(
    viewModel: AccountViewModel,
    onBack: () -> Unit,
    onOpenDocuments: () -> Unit = {},
    onOpenSupport: () -> Unit = {},
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val snackbarHostState = remember { SnackbarHostState() }
    val session = state.session
    val isDriver = session?.isDriver == true

    var firstname by remember(session) {
        mutableStateOf(
            if (isDriver) session?.driver?.fullname?.firstname.orEmpty()
            else session?.user?.fullname?.firstname.orEmpty(),
        )
    }
    var lastname by remember(session) {
        mutableStateOf(
            if (isDriver) session?.driver?.fullname?.lastname.orEmpty()
            else session?.user?.fullname?.lastname.orEmpty(),
        )
    }
    var phone by remember(session) {
        mutableStateOf(
            if (isDriver) session?.driver?.phone.orEmpty()
            else session?.user?.phone.orEmpty(),
        )
    }
    var vehicleColor by remember(session) {
        mutableStateOf(session?.driver?.vehicle?.color.orEmpty())
    }
    var vehiclePlate by remember(session) {
        mutableStateOf(session?.driver?.vehicle?.number.orEmpty())
    }
    var vehicleMakeModel by remember(session) {
        mutableStateOf(session?.driver?.vehicle?.makeModel.orEmpty())
    }
    var vehicleCapacity by remember(session) {
        mutableStateOf((session?.driver?.vehicle?.capacity ?: 4).toString())
    }
    var vehicleType by remember(session) {
        mutableStateOf(session?.driver?.vehicle?.type?.ifBlank { "car" } ?: "car")
    }
    var verificationToken by remember { mutableStateOf("") }

    LaunchedEffect(state.error) {
        state.error?.let {
            snackbarHostState.showSnackbar(it)
            viewModel.clearError()
        }
    }
    LaunchedEffect(state.message) {
        state.message?.let {
            snackbarHostState.showSnackbar(it)
            viewModel.clearMessage()
        }
    }

    val email = if (isDriver) session?.driver?.email.orEmpty() else session?.user?.email.orEmpty()

    Scaffold(
        snackbarHost = { SnackbarHost(snackbarHostState) },
        topBar = { AccountTopBar(title = "My profile", onBack = onBack) },
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 24.dp, vertical = 24.dp),
        ) {
            Text(
                text = email,
                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
            )
            Spacer(Modifier.height(6.dp))
            EmailVerificationBadge(verified = state.emailVerified)

            Spacer(Modifier.height(20.dp))
            Row2(
                first = {
                    OutlinedTextField(
                        value = firstname,
                        onValueChange = { firstname = it },
                        label = { Text("First name") },
                        singleLine = true,
                        colors = tagRideTextFieldColors(),
                        modifier = Modifier.fillMaxWidth(),
                    )
                },
                second = {
                    OutlinedTextField(
                        value = lastname,
                        onValueChange = { lastname = it },
                        label = { Text("Last name") },
                        singleLine = true,
                        colors = tagRideTextFieldColors(),
                        modifier = Modifier.fillMaxWidth(),
                    )
                },
            )
            Spacer(Modifier.height(12.dp))
            OutlinedTextField(
                value = phone,
                onValueChange = { phone = it.filter(Char::isDigit).take(11) },
                label = { Text("Phone number (10 or 11 digits)") },
                singleLine = true,
                colors = tagRideTextFieldColors(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                modifier = Modifier.fillMaxWidth(),
            )

            if (isDriver) {
                Spacer(Modifier.height(16.dp))
                Text(
                    text = "Vehicle",
                    style = MaterialTheme.typography.titleMedium.copy(
                        fontWeight = FontWeight.Bold,
                        color = readableBrand(),
                    ),
                )
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(
                        "car" to "Car",
                        "bike" to "Motorcycle (delivery)",
                        "auto" to "Auto",
                    ).forEach { (type, label) ->
                        FilterChip(
                            selected = vehicleType == type,
                            onClick = { vehicleType = type },
                            label = { Text(label) },
                            colors = FilterChipDefaults.filterChipColors(
                                containerColor = MaterialTheme.colorScheme.surfaceVariant,
                                labelColor = MaterialTheme.colorScheme.onSurface,
                                selectedContainerColor = BrandMaroon,
                                selectedLabelColor = Color.White,
                            ),
                        )
                    }
                }
                Spacer(Modifier.height(10.dp))
                OutlinedTextField(
                    value = vehicleMakeModel,
                    onValueChange = { vehicleMakeModel = it },
                    label = { Text("Car / Vehicle make & model") },
                    placeholder = { Text("e.g. Toyota Corolla, Honda Accord") },
                    singleLine = true,
                    colors = tagRideTextFieldColors(),
                    modifier = Modifier.fillMaxWidth(),
                )
                Spacer(Modifier.height(10.dp))
                Row2(
                    first = {
                        OutlinedTextField(
                            value = vehicleColor,
                            onValueChange = { vehicleColor = it },
                            label = { Text("Color") },
                            singleLine = true,
                            colors = tagRideTextFieldColors(),
                            modifier = Modifier.fillMaxWidth(),
                        )
                    },
                    second = {
                        OutlinedTextField(
                            value = vehiclePlate,
                            onValueChange = { vehiclePlate = it },
                            label = { Text("License plate") },
                            singleLine = true,
                            colors = tagRideTextFieldColors(),
                            modifier = Modifier.fillMaxWidth(),
                        )
                    },
                )
                Spacer(Modifier.height(10.dp))
                OutlinedTextField(
                    value = vehicleCapacity,
                    onValueChange = { vehicleCapacity = it.filter(Char::isDigit).take(2) },
                    label = { Text("Capacity") },
                    singleLine = true,
                    colors = tagRideTextFieldColors(),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    modifier = Modifier.fillMaxWidth(),
                )
            }

            Spacer(Modifier.height(20.dp))
            PrimaryButton(
                label = "Save changes",
                loading = state.loading,
                onClick = {
                    if (isDriver) {
                        viewModel.saveDriverProfile(
                            firstname,
                            lastname,
                            phone,
                            vehicleColor,
                            vehiclePlate,
                            vehicleCapacity.toIntOrNull() ?: 1,
                            vehicleType,
                            vehicleMakeModel,
                        )
                    } else {
                        viewModel.saveProfile(firstname, lastname, phone)
                    }
                },
            )

            if (isDriver) {
                Spacer(Modifier.height(12.dp))
                OutlinedButton(
                    onClick = onOpenDocuments,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text("Documents & bank details")
                }
            }
            Spacer(Modifier.height(12.dp))
            OutlinedButton(
                onClick = onOpenSupport,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text("Support centre")
            }

            if (!state.emailVerified) {
                Spacer(Modifier.height(28.dp))
                Text(
                    text = "Email verification",
                    style = MaterialTheme.typography.titleMedium.copy(
                        fontWeight = FontWeight.Bold,
                        color = readableBrand(),
                    ),
                )
                Spacer(Modifier.height(6.dp))
                Text(
                    text = "Verify your email to unlock all features. We will send a verification link to $email.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = readableMuted(),
                )
                Spacer(Modifier.height(10.dp))
                PrimaryButton(
                    label = if (state.verificationEmailSent) {
                        "Verification email sent"
                    } else {
                        "Send verification email"
                    },
                    loading = state.loading,
                    onClick = { viewModel.sendVerificationEmail() },
                )
                if (state.verificationEmailSent) {
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(
                        value = verificationToken,
                        onValueChange = { verificationToken = it },
                        label = { Text("Verification token from email") },
                        singleLine = true,
                        colors = tagRideTextFieldColors(),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Spacer(Modifier.height(10.dp))
                    PrimaryButton(
                        label = "Verify email",
                        loading = state.loading,
                        onClick = { viewModel.verifyEmail(verificationToken) },
                    )
                }
            }
        }
    }
}

@Composable
private fun EmailVerificationBadge(verified: Boolean) {
    val successColor = readableSuccess()
    Card(
        colors = CardDefaults.cardColors(
            containerColor = if (verified) softSuccessContainer()
            else MaterialTheme.colorScheme.errorContainer,
        ),
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
        ) {
            Icon(
                imageVector = if (verified) Icons.Filled.CheckCircle else Icons.Filled.Warning,
                contentDescription = null,
                tint = if (verified) successColor else MaterialTheme.colorScheme.onErrorContainer,
                modifier = Modifier.height(18.dp),
            )
            Spacer(Modifier.width(6.dp))
            Text(
                text = if (verified) "Email verified" else "Email not verified",
                style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
                color = if (verified) successColor else MaterialTheme.colorScheme.onErrorContainer,
            )
        }
    }
}

@Composable
fun AccountTopBar(
    title: String,
    onBack: () -> Unit,
    actions: @Composable () -> Unit = {},
) {
    Surface(
        color = MaterialTheme.colorScheme.surface,
        contentColor = MaterialTheme.colorScheme.onSurface,
        shadowElevation = 1.dp,
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier
                .fillMaxWidth()
                .statusBarsPadding()
                .height(64.dp)
                .padding(horizontal = 8.dp),
        ) {
            IconButton(onClick = onBack) {
                Icon(
                    imageVector = Icons.Filled.ArrowBack,
                    contentDescription = "Back",
                    tint = MaterialTheme.colorScheme.onSurface,
                )
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = if (com.tagride.app.BuildConfig.APP_ROLE == "driver") {
                        "TAGRIDE DRIVER"
                    } else {
                        "TAGRIDE RIDER"
                    },
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.primary,
                )
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleLarge,
                    color = MaterialTheme.colorScheme.onSurface,
                )
            }
            actions()
        }
    }
}
