interface SlotProps
{
  url: string | null;
  className?: string;
  title?: string;
}

export default function Slot({ url, className = '', title }: SlotProps)
{
  return url ? (
    <img src={url} alt="" title={title} className={`match-card__slot ${className}`} />
  ) : (
    <div title={title} className={`match-card__slot match-card__slot--empty ${className}`} />
  );
}