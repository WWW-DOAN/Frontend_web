"use client";

import React from "react";
import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  List,
  ListItemText,
  Radio,
  Box,
  Typography,
} from "@mui/material";
import { styled } from "@mui/material/styles";
import { useLanguageContext } from "@/src/common/context/LanguageContext";
import i18n from "@/src/common/i18n/i18n";

const LanguageItem = styled(Button)(({ theme }) => ({
  borderRadius: 8,
  margin: "4px 0",
  padding: "12px 16px",
  justifyContent: "flex-start",
  textTransform: "none",
  backgroundColor: "transparent",
  border: "1px solid var(--app-border)",
  "&:hover": {
    backgroundColor: "var(--app-surface-2)",
    borderColor: "var(--app-border-strong)",
  },
}));

interface LanguageSwitcherProps {
  open: boolean;
  onClose: () => void;
}

const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({ open, onClose }) => {
  const { t } = useTranslation();
  const { changeLanguage: contextChangeLanguage } = useLanguageContext();
  const [selectedLanguage, setSelectedLanguage] = React.useState(i18n.language);

  const languages = [
    { code: "vi", name: "Vietnamese", nativeName: "Tiếng Việt" },
    { code: "en", name: "English", nativeName: "English" },
  ];

  React.useEffect(() => {
    setSelectedLanguage(i18n.language);
  }, [open]);

  const handleLanguageSelect = (languageCode: string) => {
    setSelectedLanguage(languageCode);
  };

  const handleConfirm = () => {
    if (selectedLanguage !== i18n.language) {
      contextChangeLanguage(selectedLanguage);
    }
    onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600, fontSize: "1.25rem" }}>
        {t("COMMON.LANGUAGE")}
      </DialogTitle>
      
      <DialogContent>
          {languages.map((language) => (
            <LanguageItem
              key={language.code}
              onClick={() => handleLanguageSelect(language.code)}
              fullWidth
              sx={{
                mb: 1.5,
                py: 1.5,
                px: 2,
                backgroundColor: selectedLanguage === language.code ? "#E5F1FF" : "transparent",
                borderColor: selectedLanguage === language.code ? "#005AE0" : "#E5E7EB",
                color: "inherit",
                "&:hover": {
                  backgroundColor: selectedLanguage === language.code ? "#E5F1FF" : "#F8FAFC",
                  borderColor: selectedLanguage === language.code ? "#005AE0" : "#D1D5DB",
                },
              }}
            >
              <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%" }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
                  <Radio
                    checked={selectedLanguage === language.code}
                    color="primary"
                    sx={{ p: 0 }}
                  />
                  <Typography variant="body1" sx={{ fontWeight: 600, color: selectedLanguage === language.code ? "#005AE0" : "#1F2937" }}>
                    {language.nativeName}
                  </Typography>
                </Box>
                <Typography variant="body2" sx={{ color: selectedLanguage === language.code ? "#005AE0" : "#6B7280" }}>
                  {language.name}
                </Typography>
              </Box>
            </LanguageItem>
          ))}
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 3 }}>
        <Button onClick={onClose} variant="outlined">
          {t("COMMON.BACK")}
        </Button>
        <Button onClick={handleConfirm} variant="contained">
          {t("COMMON.CONFIRM")}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default LanguageSwitcher;
