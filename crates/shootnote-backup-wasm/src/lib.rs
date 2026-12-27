use shootnote_backup::{
    MAX_BACKUP_BYTES, notebook_media_json, read_notebook_backup, write_notebook_backup,
};
use std::cell::RefCell;

#[derive(Default)]
struct Input {
    bytes: Vec<u8>,
    span: Option<(usize, usize)>,
    written: String,
}

thread_local! {
    static INPUT: RefCell<Input> = RefCell::new(Input::default());
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_backup_abi_version() -> u32 {
    3
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_backup_begin(length: u32) -> u32 {
    INPUT.with_borrow_mut(|input| {
        *input = Input::default();
        let length = length as usize;
        if length == 0 || length > MAX_BACKUP_BYTES {
            return 0;
        }
        input.bytes.resize(length, 0);
        1
    })
}

#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub extern "C" fn shootnote_backup_input_ptr() -> u32 {
    INPUT.with_borrow_mut(|input| {
        if input.bytes.is_empty() {
            return 0;
        }
        input.bytes.as_mut_ptr() as u32
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_backup_validate(written: u32) -> u32 {
    INPUT.with_borrow_mut(|input| {
        input.span = None;
        input.written.clear();
        if written as usize != input.bytes.len() {
            return 0;
        }
        let Ok(text) = std::str::from_utf8(&input.bytes) else {
            return 0;
        };
        let Ok(backup) = read_notebook_backup(text) else {
            return 0;
        };
        let selected = backup.notebook_json;
        let Some(offset) = (selected.as_ptr() as usize).checked_sub(text.as_ptr() as usize) else {
            return 0;
        };
        if offset + selected.len() > input.bytes.len() {
            return 0;
        }
        input.span = Some((offset, selected.len()));
        1
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_backup_output_offset() -> u32 {
    INPUT.with_borrow(|input| input.span.map_or(0, |(offset, _)| offset as u32))
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_backup_output_len() -> u32 {
    INPUT.with_borrow(|input| input.span.map_or(0, |(_, length)| length as u32))
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_backup_write(written: u32) -> u32 {
    INPUT.with_borrow_mut(|input| {
        input.span = None;
        input.written.clear();
        if written as usize != input.bytes.len() {
            return 0;
        }
        let Ok(text) = std::str::from_utf8(&input.bytes) else {
            return 0;
        };
        let Ok(result) = write_notebook_backup(text) else {
            return 0;
        };
        input.written = result;
        1
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_backup_media(written: u32) -> u32 {
    INPUT.with_borrow_mut(|input| {
        input.span = None;
        input.written.clear();
        if written as usize != input.bytes.len() {
            return 0;
        }
        let Ok(text) = std::str::from_utf8(&input.bytes) else {
            return 0;
        };
        let Ok(result) = notebook_media_json(text) else {
            return 0;
        };
        input.written = result;
        1
    })
}

#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub extern "C" fn shootnote_backup_written_ptr() -> u32 {
    INPUT.with_borrow(|input| {
        if input.written.is_empty() {
            return 0;
        }
        input.written.as_ptr() as u32
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_backup_written_len() -> u32 {
    INPUT.with_borrow(|input| input.written.len() as u32)
}
