"use client";

import { useState } from "react";
import { useMatrix } from "@/contexts/MatrixProvider";

export function LoginButton() {
  const { login } = useMatrix();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    setIsLoading(true);
    setError(null);
    try {
      await login();
    } catch (err) {
      setError(err instanceof Error ? err.message : "ログインに失敗しました。");
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <button
        type="button"
        onClick={handleLogin}
        disabled={isLoading}
        className="rounded-lg bg-ui-primary px-6 py-3 text-sm font-medium text-ui-primary-text transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isLoading ? "リダイレクト中..." : "Keycloak でログイン"}
      </button>
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
    </div>
  );
}
