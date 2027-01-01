import { JoinTeam } from "@/components/start/JoinTeam";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { afterJoining } from "@/lib/after-joining";
import { useNavigate } from "@/lib/router-compat";
import { toast } from "sonner";

interface TeamJoinModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

/** Joining another team from the account pages: the same steps as getting started. */
export function TeamJoinModal({
  isOpen,
  onClose,
  onSuccess,
}: TeamJoinModalProps) {
  const navigate = useNavigate();
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogTitle className="sr-only">Join a team</DialogTitle>
        <DialogDescription className="sr-only">
          Enter the code the coach gave you
        </DialogDescription>
        <JoinTeam
          onJoined={(joined) => {
            toast.success(
              joined.pending
                ? `Request sent. ${joined.teamName}'s staff approve you first.`
                : `You've joined ${joined.teamName}`,
            );
            onSuccess();
            onClose();
            void afterJoining(joined, null).then((path) => path && navigate(path));
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
