import { useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Paper,
  Stack,
  Typography,
} from "@mui/material";
import { PlayArrowRoundedIcon } from "../../components/icons";
import { useI18n } from "../../hooks/I18n";
import {
  getDoubaoAccounts,
  testDoubaoAccount,
} from "../../libs/doubaoAccounts";

const DoubaoAccounts = () => {
  const i18n = useI18n();
  const accounts = useMemo(() => getDoubaoAccounts(), []);
  const [results, setResults] = useState({});
  const [testingIndex, setTestingIndex] = useState(null);

  const handleTest = async (account) => {
    if (testingIndex !== null) return;
    setTestingIndex(account.index);
    setResults((prev) => ({
      ...prev,
      [account.index]: { status: "testing" },
    }));
    try {
      const result = await testDoubaoAccount(account.cookie);
      setResults((prev) => ({
        ...prev,
        [account.index]: {
          status: "success",
          preview: result?.preview || "",
        },
      }));
    } catch (error) {
      setResults((prev) => ({
        ...prev,
        [account.index]: {
          status: "error",
          message: error?.message || String(error),
        },
      }));
    } finally {
      setTestingIndex(null);
    }
  };

  return (
    <Stack spacing={3} sx={{ pb: 2 }}>
      {accounts.length === 0 ? (
        <Alert severity="warning">{i18n("doubao_accounts_empty")}</Alert>
      ) : (
        <>
          <Alert
            severity="info"
            sx={{ "& .MuiAlert-message": { width: "100%" } }}
          >
            <Stack spacing={0.5}>
              <Typography variant="body2" fontWeight={600}>
                {i18n("doubao_accounts_count").replace(
                  "{count}",
                  String(accounts.length)
                )}
              </Typography>
              <Typography variant="body2">
                {i18n("doubao_accounts_rotation_note")}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {i18n("doubao_accounts_test_hint")}
              </Typography>
            </Stack>
          </Alert>

          <Stack spacing={2}>
            {accounts.map((account) => {
              const result = results[account.index];
              const isTesting = result?.status === "testing";
              const busy = testingIndex !== null;
              return (
                <Paper
                  key={account.index}
                  variant="outlined"
                  sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: 2 }}
                >
                  <Stack
                    direction={{ xs: "column", sm: "row" }}
                    spacing={2}
                    alignItems={{ xs: "stretch", sm: "center" }}
                  >
                    <Stack spacing={0.75} sx={{ flex: 1, minWidth: 0 }}>
                      <Typography variant="subtitle1" fontWeight={600}>
                        {i18n("doubao_account_label").replace(
                          "{index}",
                          String(account.index + 1)
                        )}
                      </Typography>
                      <Box>
                        <Chip
                          size="small"
                          variant="outlined"
                          label={
                            account.identity ||
                            i18n("doubao_account_cookie_hidden")
                          }
                          sx={{
                            fontFamily: "monospace",
                            maxWidth: "100%",
                          }}
                        />
                      </Box>
                    </Stack>
                    <Button
                      variant="outlined"
                      onClick={() => handleTest(account)}
                      disabled={busy}
                      startIcon={
                        isTesting ? (
                          <CircularProgress size={16} color="inherit" />
                        ) : (
                          <PlayArrowRoundedIcon />
                        )
                      }
                      sx={{ flexShrink: 0 }}
                    >
                      {isTesting
                        ? i18n("doubao_account_testing")
                        : i18n("doubao_account_test")}
                    </Button>
                  </Stack>

                  {result?.status === "success" && (
                    <Alert severity="success" sx={{ mt: 2 }}>
                      {result.preview
                        ? i18n("doubao_account_test_result").replace(
                            "{text}",
                            result.preview
                          )
                        : i18n("doubao_account_test_success")}
                    </Alert>
                  )}
                  {result?.status === "error" && (
                    <Alert severity="error" sx={{ mt: 2 }}>
                      {`${i18n("doubao_account_test_failed")}：${result.message}`}
                    </Alert>
                  )}
                </Paper>
              );
            })}
          </Stack>
        </>
      )}
    </Stack>
  );
};

export default DoubaoAccounts;
