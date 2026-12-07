/** Profile picture, falling back to the first letter of the name. */
export default function Avatar({ user, size = 34 }: { user: { username: string; avatar?: string | null }; size?: number }) {
  const style = { width: size, height: size, fontSize: Math.round(size * 0.42) };
  if (user.avatar)
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="avatar" src={user.avatar} alt="" style={{ ...style, objectFit: "cover" }} />;
  return (
    <span className="avatar" aria-hidden="true" style={style}>
      {user.username.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}
