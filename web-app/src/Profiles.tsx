import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { request, devicePath } from "./api";
import { Button, Problem } from "./ui";
import { useText } from "./i18n";
import {
  sameTiming,
  snapshotTiming,
  type Timing,
  type TimingProfile,
} from "./types";

export const demoProfiles: TimingProfile[] = [
  {
    id: "demo-work",
    name: "Work",
    timing: { ext_record: 30, ext_moving_record: 10, ext_send: 600, bat_record: 300, bat_send_every: 4, low_record: 900, low_send_every: 4, low_battery: 50 },
  },
  {
    id: "demo-live",
    name: "Live Tracking",
    timing: { ext_record: 5, ext_moving_record: 2, ext_send: 30, bat_record: 60, bat_send_every: 2, low_record: 300, low_send_every: 1, low_battery: 50 },
  },
];

function useDuration() {
  const t = useText();
  return (seconds: number) =>
    seconds % 3600 === 0
      ? `${seconds / 3600} ${t("unitHour")}`
      : seconds % 60 === 0
        ? `${seconds / 60} ${t("unitMinute")}`
        : `${seconds} ${t("unitSecond")}`;
}

function Summary({ timing }: { timing: Timing }) {
  const t = useText(),
    duration = useDuration();
  return (
    <ul className="profile-summary">
      <li>
        {t("profileExternal")}: {timing.ext_record === 5 && timing.ext_moving_record === 2 && timing.ext_send === 30
          ? t("profileLive")
          : <>{t("profilePoint")} {duration(timing.ext_record)}, {t("profileMoving")}{" "}
              {duration(timing.ext_moving_record)}, {t("profileSend")} {duration(timing.ext_send)}</>}
      </li>
      <li>
        {t("profileBattery")} ≥ {timing.low_battery}%: {t("profilePoint")} {duration(timing.bat_record)},{" "}
        {t("profileSendEvery")} {timing.bat_send_every} ({duration(timing.bat_record * timing.bat_send_every)})
      </li>
      <li>
        {t("profileBattery")} &lt; {timing.low_battery}%: {t("profilePoint")} {duration(timing.low_record)},{" "}
        {t("profileSendEvery")} {timing.low_send_every} ({duration(timing.low_record * timing.low_send_every)})
      </li>
    </ul>
  );
}

export function ProfilesSection({
  deviceId,
  snapshot,
  token,
  demo,
  notify,
}: {
  deviceId: string;
  snapshot: string | null;
  token: string;
  demo: boolean;
  notify: (text: string) => void;
}) {
  const t = useText(),
    client = useQueryClient();
  const profiles = useQuery({
    queryKey: ["profiles"],
    queryFn: ({ signal }) =>
      demo
        ? Promise.resolve({ profiles: demoProfiles })
        : request<{ profiles: TimingProfile[] }>("/profiles", token, undefined, signal),
  });
  const apply = useMutation({
    mutationFn: (id: string) => request(devicePath(deviceId, "/profile"), token, { profile_id: id }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["commands", deviceId] });
      notify(t("profileQueued"));
    },
  });
  const [choice, setChoice] = useState("");
  const current = snapshot ? snapshotTiming(snapshot) : null;
  const list = profiles.data?.profiles ?? [];
  const active = list.find((profile) => sameTiming(current, profile.timing));
  const selected = list.find((profile) => profile.id === choice) ?? active ?? list[0];
  return (
    <section className="flat-section">
      <h3>{t("profiles")}</h3>
      <p className="muted">
        {!current ? t("profileUnknown") : active ? `${t("activeProfile")}: ${active.name}` : t("customProfile")}
      </p>
      {profiles.error && <Problem error={profiles.error} />}
      {selected && (
        <>
          <label>
            {t("profileName")}
            <select
              value={selected.id}
              onChange={(event) => {
                setChoice(event.target.value);
                apply.reset();
              }}
              disabled={apply.isPending}
            >
              {list.map((profile) => (
                <option key={profile.id} value={profile.id}>{profile.name}</option>
              ))}
            </select>
          </label>
          <Summary timing={selected.timing} />
          <Button
            className="primary"
            disabled={demo || apply.isPending || profiles.isError}
            onClick={() => apply.mutate(selected.id)}
          >
            {t("applyProfile")}
          </Button>
        </>
      )}
      {apply.error && <Problem error={apply.error} />}
    </section>
  );
}
