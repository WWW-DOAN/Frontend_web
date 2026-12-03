"use client";

import { Box, Button, Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import SectionBlock from "./SectionBlock";
import { AttachmentDto } from "@/src/common/interface/chat-interface";
import { useTrans } from "@/src/common/utilities/hook/trans";


interface FileSectionProps {
    items: AttachmentDto[];
    onViewAll?: () => void;
}

const EmptyHint = styled(Typography)({
    padding: "0 16px 16px",
    textAlign: "center",
    fontSize: 14,
    lineHeight: 1.6,
    color: "var(--app-text-secondary)",
});

const ItemList = styled(Box)({
    padding: "0 20px 16px",
});

const ItemRow = styled("a")({
    display: "flex",
    alignItems: "flex-start",
    gap: 10,
    padding: "10px 0",
    textDecoration: "none",
    cursor: "pointer",
    "&:hover": {
        "& .file-title": {
            color: "var(--app-accent)",
            textDecoration: "underline",
        }
    }
});

const ItemContent = styled(Box)({
    minWidth: 0,
    flex: 1,
});

const ItemTitle = styled(Typography)({
    fontSize: 14,
    color: "var(--app-text)",
    wordBreak: "break-word",
    fontFamily: "inherit",
});

const ItemSub = styled(Typography)({
    fontSize: 12,
    color: "var(--app-text-secondary)",
    marginTop: 2,
});

export default function FileSection({ items, onViewAll }: FileSectionProps) {
    const t = useTrans();
    const formatFileSize = (size?: number) => {
        if (!size || Number.isNaN(size)) return "";
        if (size < 1024) return `${size} B`;
        if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
        return `${(size / (1024 * 1024)).toFixed(1)} MB`;
    }
    return (
        <SectionBlock title={t("CONVO.FILE_TITLE")} defaultOpen>
            {items.length > 0 ? (
                <ItemList>
                    {items.slice(0, 6).map((file) => (
                        <ItemRow key={file.key || file.name} href={file.url} target="_blank" rel="noopener noreferrer">
                            <DescriptionOutlinedIcon sx={{ color: "var(--app-accent)", mt: "2px" }} />
                            <ItemContent>
                                <ItemTitle className="file-title">{file.name}</ItemTitle>
                                <ItemSub>{formatFileSize(file.size)}</ItemSub>
                            </ItemContent>
                        </ItemRow>
                    ))}
                    {items.length > 0 && (
                        <Button fullWidth size="small" onClick={onViewAll} sx={{ mt: 0.5, textTransform: "none" }}>
                            {t("CONVO.VIEW_ALL")}
                        </Button>
                    )}
                </ItemList>
            ) : (
                <EmptyHint>{t("CONVO.FILE_EMPTY")}</EmptyHint>
            )}
        </SectionBlock>
    );
}