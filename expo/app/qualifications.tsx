import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Text, View } from "react-native";

import { FormScreen } from "@/components/FormScreen";
import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { getMyQualifications, type GetMyQualificationsOutput } from "@/lib/api.gen";
import { BackendUnavailableError } from "@/lib/lovable-api";

/** Your own coaching badges, courses and first aid. Your teams' staff read them on the Staff page. */
export default function QualificationsScreen() {
  const router = useRouter();
  const [data, setData] = useState<GetMyQualificationsOutput | null>(null);
  const [failed, setFailed] = useState<"error" | "unavailable" | null>(null);
  const load = useCallback(async () => {
    try {
      setData(await getMyQualifications());
      setFailed(null);
    } catch (error) {
      setFailed(error instanceof BackendUnavailableError ? "unavailable" : "error");
    }
  }, []);
  // Read again on coming back from the form.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  return (
    <FormScreen title="YOUR QUALIFICATIONS">
      {!data ? (
        <View className="-mx-margin mt-group">{failed ? <LoadFailed what="your qualifications" unavailable={failed === "unavailable"} onRetry={() => void load()} /> : <ListSkeleton hero={false} />}</View>
      ) : (
        <>
          <Text className="mt-stack text-[17px] leading-[24px] text-muted-foreground">
            {data.items.length === 0 ? "Add your coaching badges, courses, first aid and anything else you have trained in. " : ""}
            {data.who}
          </Text>
          <View className="mt-group">
            {data.items.map((item) => (
              <View key={item.id} className="min-h-[56px] flex-row items-center gap-item py-stack">
                <View accessible className="flex-1">
                  <Text className="text-[17px] leading-[22px] text-foreground">{item.title}</Text>
                  <Text className="text-[15px] leading-[20px] text-muted-foreground">{item.detail}</Text>
                  {item.when ? <Text className={`text-[15px] leading-[20px] ${item.state === "over" ? "text-destructive" : item.state === "soon" ? "font-semibold text-foreground" : "text-muted-foreground"}`}>{item.when}</Text> : null}
                </View>
                <Button variant="ghost" accessibilityLabel={`Change ${item.title}`} onPress={() => router.push({ pathname: "/qualification", params: { id: item.id } })}>
                  Change
                </Button>
              </View>
            ))}
          </View>
          <Button className="mt-group min-h-[52px]" onPress={() => router.push("/qualification")}>
            Add a qualification
          </Button>
        </>
      )}
    </FormScreen>
  );
}
