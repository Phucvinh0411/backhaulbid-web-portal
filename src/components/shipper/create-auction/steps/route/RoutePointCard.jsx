import Box from "@mui/material/Box";
import TextField from "@mui/material/TextField";
import AddressPickerField from "@/components/address-picker";
import RoutePointHeader from "./RoutePointHeader";

/** One route point (A or B): address picker plus on-site contact. Field names come from config. */
export default function RoutePointCard({
  config,
  form,
  updateForm,
  saving,
  addressError,
  onOpenAddressBook,
  onSave,
}) {
  const place = form[config.placeField];
  const contactName = form[config.contactNameField];
  const contactPhone = form[config.contactPhoneField];

  return (
    <section className="space-y-5 rounded-xl border border-line/80 bg-white p-6 shadow-xs">
      <RoutePointHeader
        config={config}
        saving={saving}
        onOpenAddressBook={() => onOpenAddressBook(config.target)}
        onSave={() => onSave(config.target, place, { contactName, contactPhone })}
      />

      <Box
        sx={{
          // Autocomplete's FilledInput already shifts paddingTop down for the floating label; reset InputAdornment's extra top offset so the search icon aligns with the input text.
          "& .MuiAutocomplete-inputRoot.MuiFilledInput-root": {
            paddingTop: "19px",
            paddingBottom: "5px",
            paddingLeft: "12px",
            alignItems: "center",
          },
          "& .MuiAutocomplete-inputRoot.MuiFilledInput-root .MuiInputAdornment-filled.MuiInputAdornment-positionStart": {
            marginTop: 0,
            height: "auto",
            alignSelf: "center",
          },
        }}
      >
        <AddressPickerField
          required
          value={place}
          onChange={(next) => updateForm(config.placeField, next)}
          label={config.addressLabel}
          placeholder={config.addressPlaceholder}
          mapTitle={config.mapTitle}
          error={Boolean(addressError)}
          helperText={addressError || undefined}
        />
      </Box>

      <div className="grid grid-cols-1 gap-5 pt-1 md:grid-cols-2">
        <TextField
          fullWidth
          label={config.contactNameLabel}
          name={config.contactNameField}
          value={contactName}
          onChange={(event) => updateForm(config.contactNameField, event.target.value)}
          placeholder={config.contactNamePlaceholder}
        />
        <TextField
          fullWidth
          label={config.contactPhoneLabel}
          name={config.contactPhoneField}
          value={contactPhone}
          onChange={(event) => updateForm(config.contactPhoneField, event.target.value)}
          placeholder={config.contactPhonePlaceholder}
          inputProps={{ inputMode: "tel" }}
        />
      </div>
    </section>
  );
}
