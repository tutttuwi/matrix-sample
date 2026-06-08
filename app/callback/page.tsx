"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { Button } from "@/components/ui/button";
import { useMatrix } from "@/contexts/MatrixProvider";
import { consumeMatrixReturnTo } from "@/lib/matrix/return-to";

function CallbackHandler() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { completeLogin } = useMatrix();
  const loginToken = searchParams.get("loginToken");
  const [error, setError] = useState<string | null>(
    loginToken ? null : "loginToken が見つかりません。",
  );

  useEffect(() => {
    if (!loginToken) {
      return;
    }

    let cancelled = false;

    void completeLogin(loginToken)
      .then(() => {
        if (!cancelled) {
          router.replace(consumeMatrixReturnTo("/chat"));
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "ログイン処理に失敗しました。",
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [completeLogin, loginToken, router]);

  if (error) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6">
        <p className="text-sm text-destructive">{error}</p>
        <Button variant="outline" onClick={() => router.replace("/dashboard")}>
          ダッシュボードへ戻る
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
      Matrix ログインを完了しています...
    </div>
  );
}

export default function CallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
          読み込み中...
        </div>
      }
    >
      <CallbackHandler />
    </Suspense>
  );
}
