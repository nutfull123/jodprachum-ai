#![forbid(unsafe_code)]

//! Experimental, platform-independent ShootNote domain logic.
//! This crate is not wired into the web app until its parity and browser gates pass.

pub mod paper;

pub mod stroke;

pub mod pen_input;

pub mod stroke_path;

pub mod centerline;

pub mod ink_outline;

pub mod eraser;

pub mod eraser_drag;

pub mod lww;

pub mod page_merge;

pub mod history;
