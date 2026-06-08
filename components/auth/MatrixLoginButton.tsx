"use client";

import { useState } from "react";
import { MessageSquare } from "lucide-react";

import { useMatrix } from "@/contexts/MatrixProvider";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type MatrixLoginButtonProps = {
  returnTo?: string;
};

export function MatrixLoginButton({ returnTo = "/chat" }: MatrixLoginButtonProps) {
  const { login } = useMatrix();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    setIsLoading(true);
    setError(null);
    try {
      await login(returnTo);
    } catch (err) {
      setError(err instanceof Error ? err.message : "接続に失敗しました。");
      setIsLoading(false);
    }
  };

  return (
    <Card className="mx-auto w-full max-w-md">
      <CardHeader className="text-center">
        <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-secondary">
          <MessageSquare className="h-6 w-6 text-foreground" />
        </div>
        <CardTitle>Matrix チャットに接続</CardTitle>
        <CardDescription>
          チャット機能を利用するには Synapse 経由で Matrix に認証する必要があります。
          同じ Keycloak アカウントで SSO ログインします。
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col items-center gap-3">
        <Button onClick={handleLogin} disabled={isLoading} className="w-full">
          {isLoading ? "リダイレクト中..." : "Synapse で接続"}
        </Button>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
      </CardContent>
    </Card>
  );
}
