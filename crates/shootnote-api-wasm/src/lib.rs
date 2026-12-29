use serde_json::Value;
use shootnote_api::public_version;
use std::cell::RefCell;

const MAX_INPUT: usize = 16 * 1024;
const MAX_OUTPUT: usize = 64 * 1024;

#[derive(Default)]
struct State {
    input: Vec<u8>,
    output: Vec<u8>,
}

thread_local! {
    static STATE: RefCell<State> = RefCell::new(State::default());
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_version_abi() -> u32 {
    1
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_version_begin(length: u32) -> u32 {
    STATE.with_borrow_mut(|state| {
        *state = State::default();
        if length == 0 || length as usize > MAX_INPUT {
            return 0;
        }
        state.input.resize(length as usize, 0);
        1
    })
}

#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub extern "C" fn shootnote_version_input_ptr() -> u32 {
    STATE.with_borrow_mut(|state| {
        if state.input.is_empty() {
            0
        } else {
            state.input.as_mut_ptr() as u32
        }
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_version_run(written: u32) -> u32 {
    STATE.with_borrow_mut(|state| {
        state.output.clear();
        let input = std::mem::take(&mut state.input);
        if input.is_empty() || written as usize != input.len() {
            return 0;
        }
        let Ok(values) = serde_json::from_slice::<Vec<Value>>(&input) else {
            return 0;
        };
        if values.len() != 3 || !values.iter().all(|v| v.is_null() || v.is_string()) {
            return 0;
        }
        let value = public_version(values[0].as_str(), values[1].as_str(), values[2].as_str());
        let Ok(output) = serde_json::to_vec(&value) else {
            return 0;
        };
        if output.len() > MAX_OUTPUT {
            return 0;
        }
        state.output = output;
        1
    })
}

#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub extern "C" fn shootnote_version_output_ptr() -> u32 {
    STATE.with_borrow(|state| {
        if state.output.is_empty() {
            0
        } else {
            state.output.as_ptr() as u32
        }
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_version_output_len() -> u32 {
    STATE.with_borrow(|state| state.output.len() as u32)
}
