import { Book } from "@/lib/books";

export default function BookCover({ book, small = false }: { book: Book; small?: boolean }) {
  return <div className={`book-object ${small ? "small" : ""}`} style={{ "--cover": book.color, "--ink": book.ink } as React.CSSProperties}>
    <div className="book-pages" /><div className="book-front">
      <span className="cover-edition">SOLIBRARY EDITIONS</span>
      <span className="cover-title">{book.title}</span>
      <div className={`cover-art ${book.motif}`}><i /><i /><i /></div>
      <span className="cover-author">{book.author}</span>
    </div><div className="book-spine" />
  </div>;
}
