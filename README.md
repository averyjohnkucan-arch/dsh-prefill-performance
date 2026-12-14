# Prefill performance

See **PP** next to the output speed below the message box in DeepSeek Harness Web. In **Detailed** mode, click the gauge to open **Session statistics**. The **Prefill performance (PP)** row appears directly below **Tokens per second (TPS)**. **Compact** mode shows both speeds without the menu. Choose the mode in **Settings → General → Performance & usage**.

## Install

In **Plugins → Add plugin**, select the local folder containing this file and `package.json`. Leave the folder in place while it is linked. Open or reload a session after enabling. If Harness requests a restart, restart the Web profile. Disabling the plugin restores the built-in activity control.

## Reading the estimate

PP is the total number of newly processed input tokens divided by the total seconds to first token for the same completed requests. Each request contributes its uncached input tokens plus any cache-write tokens. Cache-read tokens are already separate in Harness and never enter the numerator. If the provider does not distinguish cache hits, the estimate relies on its reported input count.

For example, 1,200 fresh tokens in 2 seconds and 300 in 1 second give **PP ≈500 tok/s** for the session. The `≈` marks an end-to-end estimate. Harness records first-token timestamps, so preparation, queueing, transport and the first generated token can affect this measurement. Engine benchmarks can report higher pure prefill speeds.

The gauge updates when the assistant message settles. A dash means no usable sample yet. Fully cached, interrupted, failed or untimed requests contribute neither tokens nor time. After a retry, only the successful attempt contributes, timed from the retry start. Historical requests with the necessary events count across reloads, pagination and compaction. The rate covers all models used in that session.

The plugin reads existing events locally. It adds no tools, model calls, files of session content or network requests. Only the resulting rate is sent to the Harness client. The ordinary session projection cache can retain numeric totals and an open request boundary.

## Compatibility and development

Built against DeepSeek Harness Web 0.2.2-rc.4. This bundle uses the documented `conversation.composer.dock` activity entry at order 0. A second plugin replacing that same entry can take precedence. The separate usage and context controls keep their own registrations.

The Host registers `prefillPerformance` with `sessionProjections`. The Client uses the existing `sessionStats` projection for the original readings. The installed references for this version are the bundled `dsh-doc` skill, `docs/user/develop/basic/publish.md`, the UI Chat README and `StatsPills.tsx`, the Session Stats and Session Projection READMEs, and the LLM package’s `types.ts` and `assistant-stream.ts`.

No build step is needed. For standalone development, install the development dependencies in a separate checkout and run `npm test`. The Harness supplies the runtime peers for a linked bundle.
