use axum::{Router, routing::{get, post}};

/// The server also sends the day's reminders, since the library has one machine.
#[tokio::main]
async fn main() {
    tokio::spawn(library_mailer::remind_daily());
    let app = Router::new()
        .route("/books", get(books::list))
        .route("/loans", post(loans::lend))
        .route("/loans/{id}/return", post(loans::take_back));
    let listener = tokio::net::TcpListener::bind("0.0.0.0:3000").await.unwrap();
    axum::serve(listener, app).await.unwrap();
}
