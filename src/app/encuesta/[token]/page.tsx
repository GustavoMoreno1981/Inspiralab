import { PublicSurveyForm } from "@/components/survey/PublicSurveyForm";

export default async function EncuestaPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <PublicSurveyForm token={token} />;
}
