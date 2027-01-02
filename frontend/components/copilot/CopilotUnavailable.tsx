import { Panel } from "@/components/ui/panel";

/* Copilot with retrieval. No language model is configured for this deployment, and no model or
   API key is present in the project. So the copilot is shown as unavailable rather than answering
   from a stand-in. This page says exactly what is missing. */
export function CopilotUnavailable() {
  return (
    <Panel label="Copilot status">
      <div className="space-y-3 p-4 text-sm text-steel-300" data-testid="copilot-unavailable">
        <p className="text-amber">The copilot is unavailable in this deployment.</p>
        <p>It would need a language model and its API key on the backend. Neither is configured, so this page does not answer questions.</p>
        <p className="text-xs text-steel-500">
          Nothing has been sent to any service, and no answer is generated. Enabling it needs a key, and a key may be a paid service, so it needs your approval first.
        </p>
      </div>
    </Panel>
  );
}
