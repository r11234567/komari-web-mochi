import { useEffect, useState } from "react";
import { passkeyLogin } from "@/api/connect";

export function usePasskeyStatus(override?: boolean) {
  const [enabled, setEnabled] = useState<boolean | undefined>(override);
  useEffect(() => {
    if (override !== undefined) return;
    const abort = new AbortController();
    passkeyLogin.getPasskeyStatus({}, { signal: abort.signal })
      .then(({ enabled }) => { if (!abort.signal.aborted) setEnabled(enabled); })
      .catch(() => { if (!abort.signal.aborted) setEnabled(false); });
    return () => abort.abort();
  }, [override]);
  return override !== undefined ? override : enabled;
}
