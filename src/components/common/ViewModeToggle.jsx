"use client";

import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import { ViewModule as ViewModuleIcon, ViewList as ViewListIcon } from "@mui/icons-material";

export default function ViewModeToggle({ viewMode, onChange, size = "small", sx = {} }) {
  const handleChange = (e, newMode) => {
    if (newMode !== null) {
      onChange(newMode);
    }
  };

  return (
    <ToggleButtonGroup
      value={viewMode}
      exclusive
      onChange={handleChange}
      size={size}
      aria-label="Chế độ hiển thị"
      sx={sx}
    >
      <ToggleButton value="CARD" aria-label="Chế độ thẻ">
        <ViewModuleIcon />
      </ToggleButton>
      <ToggleButton value="TABLE" aria-label="Chế độ bảng">
        <ViewListIcon />
      </ToggleButton>
    </ToggleButtonGroup>
  );
}
