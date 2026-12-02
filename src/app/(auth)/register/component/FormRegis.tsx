"use client";

import * as React from "react";
import { Box, Grid, Stack, Typography, MenuItem, Select } from "@mui/material";
import { useTrans } from "@/src/common/utilities/hook/trans";
import HttpsRoundedIcon from "@mui/icons-material/HttpsRounded";
import EmailRoundedIcon from "@mui/icons-material/EmailRounded";
import LocalPhoneRoundedIcon from "@mui/icons-material/LocalPhoneRounded";
import CakeIcon from '@mui/icons-material/Cake';
import MaleIcon from "@mui/icons-material/Male";
import FemaleIcon from "@mui/icons-material/Female";
import TransgenderIcon from "@mui/icons-material/Transgender";
import BadgeRoundedIcon from '@mui/icons-material/BadgeRounded';
import {
  AuthTextField,
  GridPswFrm,
  GridIcon,
  LoginButton,
  Forgot,
  HelperTextAuth,
  StyledGenderItem,
  StyledGenderSelect,
} from "../../Auth.styles";
import { useEffect } from "react";
import { FormikLike } from "@/src/common/interface/formik-interface";
export interface FormRegisProps {
  formik: FormikLike;
  onGoLogin: () => void;
  errorMsg?: string | null;
  loading?: boolean;
}

export default function FormRegis(props: FormRegisProps) {
  const t = useTrans();
  const {
    formik,
    onGoLogin,
    errorMsg,
    loading,
  } = props;

  const fieldError = (name: string) => {
    const touched = (formik.touched as Record<string, boolean | undefined>)[name];
    const errors = (formik.errors as Record<string, string | undefined>)[name];
    return touched && errors ? errors : "";
  };

  return (
    <Stack gap={2.5} sx={{ padding: { xs: "24px 20px 28px", sm: "28px 40px 32px" } }}>
      <form onSubmit={formik.handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        {/* USERNAME */}
        <Box>
          <GridPswFrm container size={12} $error={Boolean(fieldError("username"))}>
            <GridIcon size={1}>
              <BadgeRoundedIcon color="action" sx={{ fontSize: 20 }} />
            </GridIcon>
            <Grid size={11}>
              <AuthTextField
                name="username"
                value={formik.values.username}
                onChange={formik.handleChange}
                onBlur={formik.handleBlur}
                placeholder="Username"
                type="text"
                fullWidth
                error={Boolean(fieldError("username"))}
              />
            </Grid>
          </GridPswFrm>
          {fieldError("username") && <HelperTextAuth>{fieldError("username")}</HelperTextAuth>}
        </Box>

        {/* EMAIL */}
        <Box>
          <GridPswFrm container size={12} $error={Boolean(fieldError("email"))}>
            <GridIcon size={1}>
              <EmailRoundedIcon color="action" sx={{ fontSize: 20 }} />
            </GridIcon>
            <Grid size={11}>
              <AuthTextField
                name="email"
                value={formik.values.email}
                onChange={formik.handleChange}
                onBlur={formik.handleBlur}
                placeholder="Email"
                type="email"
                fullWidth
                error={Boolean(fieldError("email"))}
              />
            </Grid>
          </GridPswFrm>
          {fieldError("email") && <HelperTextAuth>{fieldError("email")}</HelperTextAuth>}
        </Box>

        {/* PHONE */}
        <Box>
          <GridPswFrm container size={12} $error={Boolean(fieldError("phone"))}>
            <GridIcon size={1}>
              <LocalPhoneRoundedIcon color="action" sx={{ fontSize: 20 }} />
            </GridIcon>
            <Grid size={11}>
              <AuthTextField
                name="phone"
                value={formik.values.phone ?? ""}
                onChange={formik.handleChange}
                onBlur={formik.handleBlur}
                placeholder={t("LOGIN.PHONE_PLACEHOLDER")}
                type="tel"
                autoComplete="tel"
                fullWidth
                inputProps={{ "aria-label": t("SETTINGS.PHONE"), maxLength: 255 }}
                error={Boolean(fieldError("phone"))}
              />
            </Grid>
          </GridPswFrm>
          {fieldError("phone") && <HelperTextAuth>{fieldError("phone")}</HelperTextAuth>}
        </Box>

        {/* PASSWORD */}
        <Box>
          <GridPswFrm container size={12} $error={Boolean(fieldError("password"))}>
            <GridIcon size={1}>
              <HttpsRoundedIcon color="action" sx={{ fontSize: 20 }} />
            </GridIcon>
            <Grid size={11}>
              <AuthTextField
                name="password"
                value={formik.values.password}
                onChange={formik.handleChange}
                onBlur={formik.handleBlur}
                placeholder={t("LOGIN.PASSWORD_PLACEHOLDER")}
                type="password"
                fullWidth
                error={Boolean(fieldError("password"))}
              />
            </Grid>
          </GridPswFrm>
          {fieldError("password") && <HelperTextAuth>{fieldError("password")}</HelperTextAuth>}
        </Box>

        {/* CONFIRM PASSWORD */}
        <Box>
          <GridPswFrm container size={12} $error={Boolean(fieldError("confirmPsw"))}>
            <GridIcon size={1}>
              <HttpsRoundedIcon color="action" sx={{ fontSize: 20 }} />
            </GridIcon>
            <Grid size={11}>
              <AuthTextField
                name="confirmPsw"
                value={formik.values.confirmPsw ?? ""}
                onChange={formik.handleChange}
                onBlur={formik.handleBlur}
                placeholder={t("REGIS.CONFIRM_PASSWORD_PLACEHOLDER")}
                type="password"
                fullWidth
                error={Boolean(fieldError("confirmPsw"))}
              />
            </Grid>
          </GridPswFrm>
          {fieldError("confirmPsw") && <HelperTextAuth>{fieldError("confirmPsw")}</HelperTextAuth>}
        </Box>

        {/* NAME */}
        <Box>
          <GridPswFrm container size={12} $error={Boolean(fieldError("displayName"))}>
            <GridIcon size={1}>
              <BadgeRoundedIcon color="action" sx={{ fontSize: 20 }} />
            </GridIcon>
            <Grid size={11}>
              <AuthTextField
                name="displayName"
                placeholder={t("REGIS.FULLNAME_PLACEHOLDER")}
                value={formik.values.displayName ?? ""}
                onChange={formik.handleChange}
                onBlur={formik.handleBlur}
                fullWidth
                error={Boolean(fieldError("displayName"))}
              />
            </Grid>
          </GridPswFrm>
          {fieldError("displayName") && <HelperTextAuth>{fieldError("displayName")}</HelperTextAuth>}
        </Box>

        {/* DOB */}
        <Box>
          <GridPswFrm container size={12} $error={Boolean(fieldError("dateOfBirth"))}>
            <GridIcon size={1}>
              <CakeIcon color="action" sx={{ fontSize: 20 }} />
            </GridIcon>
            <Grid size={11}>
              <AuthTextField
                name="dateOfBirth"
                value={formik.values.dateOfBirth ?? ""}
                onChange={formik.handleChange}
                onBlur={formik.handleBlur}
                type="date"
                fullWidth
                error={Boolean(fieldError("dateOfBirth"))}
              />
            </Grid>
          </GridPswFrm>
          {fieldError("dateOfBirth") && <HelperTextAuth>{fieldError("dateOfBirth")}</HelperTextAuth>}
        </Box>

        {/* GENDER */}
        <Box>
          <StyledGenderSelect
            name="gender"
            value={formik.values.gender ?? ""}
            onChange={formik.handleChange as any}
            fullWidth
            displayEmpty
            error={Boolean(fieldError("gender"))}
            renderValue={(value) => {
              if (!value) return "Chọn giới tính";

              if (value === "male")
                return (
                  <Stack direction="row" spacing={1} alignItems="center">
                    <MaleIcon fontSize="small" sx={{ color: "#1976D2" }} />
                    <Typography fontSize={15}>Nam</Typography>
                  </Stack>
                );

              if (value === "female")
                return (
                  <Stack direction="row" spacing={1} alignItems="center">
                    <FemaleIcon fontSize="small" sx={{ color: "#E91E63" }} />
                    <Typography fontSize={15}>Nữ</Typography>
                  </Stack>
                );

              return (
                <Stack direction="row" spacing={1} alignItems="center">
                  <TransgenderIcon fontSize="small" sx={{ color: "#9C27B0" }} />
                  <Typography fontSize={15}>Khác</Typography>
                </Stack>
              );
            }}
          >
            <StyledGenderItem value="" disabled>
              Chọn giới tính
            </StyledGenderItem>

            <StyledGenderItem value="male">
              <Stack direction="row" spacing={1} alignItems="center">
                <MaleIcon fontSize="small" sx={{ color: "#1976D2" }} />
                <Typography fontSize={15}>Nam</Typography>
              </Stack>
            </StyledGenderItem>

            <StyledGenderItem value="female">
              <Stack direction="row" spacing={1} alignItems="center">
                <FemaleIcon fontSize="small" sx={{ color: "#E91E63" }} />
                <Typography fontSize={15}>Nữ</Typography>
              </Stack>
            </StyledGenderItem>

            <StyledGenderItem value="other">
              <Stack direction="row" spacing={1} alignItems="center">
                <TransgenderIcon fontSize="small" sx={{ color: "#9C27B0" }} />
                <Typography fontSize={15}>Khác</Typography>
              </Stack>
            </StyledGenderItem>
          </StyledGenderSelect>
          {fieldError("gender") && <HelperTextAuth>{fieldError("gender")}</HelperTextAuth>}
        </Box>

        {errorMsg ? (
          <Typography color="error" fontSize={14} sx={{ mt: 0.5 }}>
            {errorMsg}
          </Typography>
        ) : null}

        <LoginButton type="submit" fullWidth sx={{ mt: 1 }} disabled={Boolean(loading || (formik as any).isSubmitting)}>
          {loading || (formik as any).isSubmitting ? "Đang gửi mã..." : "Tiếp tục"}
        </LoginButton>

        <Forgot onClick={onGoLogin}>Đã có tài khoản? Đăng nhập</Forgot>
      </form>
    </Stack>
  );
}
