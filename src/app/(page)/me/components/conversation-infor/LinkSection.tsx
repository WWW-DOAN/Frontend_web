"use client";

import React, { useState } from "react";
import { Box, Button, Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import LinkRoundedIcon from "@mui/icons-material/LinkRounded";
import SectionBlock from "./SectionBlock";
import { useTrans } from "@/src/common/utilities/hook/trans";

interface LinkSectionProps {
  items: string[];
  onViewAll?: () => void;
}

const EmptyHint = styled(Typography)({
  padding: "0 20px 20px",
  textAlign: "center",
  fontSize: 14,
  lineHeight: 1.6,
  color: "var(--app-text-secondary)",
});

const ItemList = styled(Box)({
  padding: "0 20px 16px",
});

const ItemRow = styled(Box)({
  display: "flex",
  alignItems: "center",
  gap: 10,
  padding: "10px 0",
});

const ItemContent = styled(Box)({
  minWidth: 0,
  flex: 1,
});

const StyledLink = styled("a")({
  fontSize: 14,
  color: "var(--app-accent)",
  textDecoration: "none",
  wordBreak: "break-word",
  fontFamily: "inherit",
  "&:hover": {
    textDecoration: "underline",
  },
});

const ViewMoreButton = styled(Box)({
  display: "flex",
  justifyContent: "center",
  alignItems: "center",
  padding: "4px 0 12px",
  cursor: "pointer",
  color: "var(--app-accent)",
  fontSize: 13,
  fontWeight: 600,
  transition: "all 0.2s ease",
  "&:hover": {
    textDecoration: "underline",
    opacity: 0.8,
  },
});

export default function LinkSection({ items, onViewAll }: LinkSectionProps) {
  const t = useTrans();
  const [expanded, setExpanded] = useState(false);
  const visibleItems = expanded ? items : items.slice(0, 8);

  return (
    <SectionBlock title={t("CONVO.LINK_TITLE")} defaultOpen>
      {items.length > 0 ? (
        <ItemList>
          {visibleItems.map((link) => (
            <ItemRow key={link}>
              <LinkRoundedIcon sx={{ color: "var(--app-accent)" }} />
              <ItemContent>
                <StyledLink href={link} target="_blank" rel="noopener noreferrer">
                  {link}
                </StyledLink>
              </ItemContent>
            </ItemRow>
          ))}
          <Button fullWidth size="small" onClick={onViewAll} sx={{ textTransform: "none" }}>
            {t("CONVO.VIEW_ALL")}
          </Button>
          {items.length > 8 && (
            <>
              <ViewMoreButton onClick={() => setExpanded(!expanded)}>
                {expanded ? t("CONVO.COLLAPSE") : t("CONVO.VIEW_MORE", { count: items.length - 8 })}
              </ViewMoreButton>
            </>
          )}
        </ItemList>
      ) : (
        <EmptyHint>{t("CONVO.LINK_EMPTY")}</EmptyHint>
      )}
    </SectionBlock>
  );
}