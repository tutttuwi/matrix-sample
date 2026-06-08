import { auth } from "@/auth";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default async function DashboardPage() {
  const session = await auth();
  const displayName = session?.user?.name ?? session?.user?.email ?? "ユーザー";

  return (
    <div className="flex flex-1 flex-col gap-6 overflow-auto p-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">ダッシュボード</h2>
        <p className="text-sm text-muted-foreground">
          ようこそ、{displayName} さん
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>アプリケーション認証</CardTitle>
            <CardDescription>Keycloak OIDC セッション</CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            サイドバーやヘッダーなど、メインアプリケーションは Keycloak
            で保護されています。
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>チャット</CardTitle>
            <CardDescription>Synapse / Matrix 認証</CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            サイドバーの「チャット」から Matrix チャットを開けます。初回は
            Synapse SSO で Matrix セッションを確立してください。
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
