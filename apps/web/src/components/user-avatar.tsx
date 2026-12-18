import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

interface UserAvatarProps {
  user: { firstName: string; avatarUrl: string | null };
  size?: "sm" | "default" | "lg";
  className?: string;
}

/** Ảnh đại diện, chưa có ảnh thì hiện chữ cái đầu của tên */
export function UserAvatar({ user, size, className }: UserAvatarProps) {
  return (
    <Avatar size={size} className={className}>
      {user.avatarUrl && <AvatarImage src={user.avatarUrl} alt="" />}
      <AvatarFallback>{user.firstName.charAt(0).toUpperCase()}</AvatarFallback>
    </Avatar>
  );
}
