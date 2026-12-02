"use client";

import * as React from "react";
import { Box, Grid, IconButton, InputAdornment, Stack, Typography } from "@mui/material";
import EmailRoundedIcon from "@mui/icons-material/EmailRounded";
import HttpsRoundedIcon from "@mui/icons-material/HttpsRounded";
import VisibilityRoundedIcon from "@mui/icons-material/VisibilityRounded";
import VisibilityOffRoundedIcon from "@mui/icons-material/VisibilityOffRounded";
import {
    AuthTextField,
    GridIcon,
    GridPswFrm,
    HelperTextAuth,
    LoginButton,
    ToRegisPage,
} from "../../Auth.styles";
import { FormikLike } from "@/src/common/interface/formik-interface";

import { styled } from "@mui/material/styles";
import { useTrans } from "@/src/common/utilities/hook/trans";
const PasswordFormStyled = styled(Stack)({
    gap: 18,
    padding: "28px 40px 24px",
    "@media (max-width: 480px)": {
        padding: "20px",
    },
});

export interface LoginFormValues {
    email: string;
    password: string;
}

export interface LoginPasswordTabProps {
    formik: FormikLike<LoginFormValues>;
    loading?: boolean;
    errorMsg?: string | null;
    onGoRegister: () => void;
    onForgotPassword?: () => void;
}

export default function LoginPasswordTab(props: LoginPasswordTabProps) {
    const { formik, loading, errorMsg, onGoRegister, onForgotPassword } = props;
    const Trans = useTrans();
    const [showPassword, setShowPassword] = React.useState(false);

    return (
        <form autoComplete="off" onSubmit={formik.handleSubmit}>
            <PasswordFormStyled>
                    {/* EMAIL */}
                    <Box>
                        <GridPswFrm container size={12} $error={Boolean(formik.touched.email && formik.errors.email)}>
                            <GridIcon size={1}>
                                <EmailRoundedIcon color="action" sx={{ fontSize: 20 }} />
                            </GridIcon>

                            <Grid size={11}>
                                <AuthTextField
                                    name="email"
                                    value={formik.values.email ?? ""}
                                    onChange={formik.handleChange}
                                    onBlur={formik.handleBlur}
                                    placeholder={Trans("LOGIN.EMAIL_PLACEHOLDER")}
                                    type="email"
                                    fullWidth
                                    autoComplete="email"
                                    autoFocus
                                    error={Boolean(formik.touched.email && formik.errors.email)}
                                />
                            </Grid>
                        </GridPswFrm>
                        {formik.touched.email && formik.errors.email && (
                            <Grid size={12}>
                                <HelperTextAuth >
                                    {formik.errors.email as string}
                                </HelperTextAuth>
                            </Grid>
                        )}
                    </Box>
                    {/* PASSWORD */}
                    <Box>
                        <GridPswFrm container size={12} $error={Boolean(formik.touched.password && formik.errors.password)}>
                            <GridIcon size={1}>
                                <HttpsRoundedIcon color="action" sx={{ fontSize: 20 }} />
                            </GridIcon>

                            <Grid size={11}>
                                <AuthTextField
                                    name="password"
                                    value={formik.values.password ?? ""}
                                    onChange={formik.handleChange}
                                    onBlur={formik.handleBlur}
                                    placeholder={Trans("LOGIN.PASSWORD_PLACEHOLDER")}
                                    type={showPassword ? "text" : "password"}
                                    fullWidth
                                    autoComplete="current-password"
                                    InputProps={{
                                        endAdornment: (
                                            <InputAdornment position="end">
                                                <IconButton
                                                    aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                                                    onClick={() => setShowPassword((prev) => !prev)}
                                                    edge="end"
                                                    size="small"
                                                    tabIndex={-1}
                                                >
                                                    {showPassword ? (
                                                        <VisibilityOffRoundedIcon sx={{ fontSize: 20 }} />
                                                    ) : (
                                                        <VisibilityRoundedIcon sx={{ fontSize: 20 }} />
                                                    )}
                                                </IconButton>
                                            </InputAdornment>
                                        ),
                                    }}
                                    error={Boolean(formik.touched.password && formik.errors.password)}
                                />
                            </Grid>
                        </GridPswFrm>
                        {formik.touched.password && formik.errors.password && (
                            <Grid size={12}>
                                <HelperTextAuth >
                                    {formik.errors.password as string}
                                </HelperTextAuth>
                            </Grid>
                        )}
                    </Box>

                    <Box sx={{ display: "flex", justifyContent: "flex-end", mt: -0.5 }}>
                        <Typography
                            variant="body2"
                            onClick={onForgotPassword}
                            sx={{
                                 color: "var(--app-accent)",
                                cursor: "pointer",
                                fontSize: 14,
                                fontWeight: 500,
                                "&:hover": { textDecoration: "underline" },
                            }}
                        >
                            {Trans("LOGIN.FORGOT_PASSWORD")}
                        </Typography>
                    </Box>
                    {errorMsg ? (
                        <Typography color="error" fontSize={14}>
                            {errorMsg}
                        </Typography>
                    ) : null}

                    <LoginButton
                        type="submit"
                        disabled={Boolean(loading)}
                        fullWidth
                        sx={{ mt: 1, mb: 0.5 }}
                    >
                        {loading ? Trans("LOGIN.LOADING") : Trans("LOGIN.SUBMIT")}
                    </LoginButton>

                    <ToRegisPage
                        onClick={onGoRegister}
                        variant="body2"
                        color="text.secondary"
                    >
                        {Trans("LOGIN.NO_ACCOUNT")}
                    </ToRegisPage>
                </PasswordFormStyled>
        </form>
    );
}
