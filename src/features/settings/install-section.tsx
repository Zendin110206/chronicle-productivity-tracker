"use client";

import { Button } from "@/components/ui/button";
import { useInstall } from "@/state/install";
import { Row, Section } from "./parts";

export function InstallSection() {
  const { installed, prompt } = useInstall();
  return (
    <Section
      title="Install"
      description="Add Chronicle to your home screen to open it like an app."
    >
      {installed ? (
        <Row label="Installed" hint="You are using the installed app right now." />
      ) : (
        <>
          {prompt && (
            <Row label="Install on this device" hint="It takes a second and needs no app store.">
              <Button onClick={() => void prompt()}>Install</Button>
            </Row>
          )}
          <Row
            label="Android"
            hint="Open this page in Chrome, tap the three dots, and choose Add to home screen."
          />
          <Row
            label="iPhone"
            hint="Open this page in Safari, tap Share, and choose Add to Home Screen."
          />
        </>
      )}
    </Section>
  );
}
