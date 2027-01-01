use shootnote_api::analysis_fields::normalize_analysis_fields;
use std::cell::RefCell;

const MAX_INPUT: usize = 1024 * 1024;
const MAX_OUTPUT: usize = 4 * 1024 * 1024;

#[derive(Default)]
struct State {
    input: Vec<u8>,
    output: Vec<u8>,
}

thread_local! {
    static STATE: RefCell<State> = RefCell::new(State::default());
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_analysis_abi() -> u32 {
    1
}

// JS writes into an owned, initialized allocation. No caller-supplied pointers.
#[unsafe(no_mangle)]
pub extern "C" fn shootnote_analysis_prepare(len: u32) -> usize {
    STATE.with_borrow_mut(|state| {
        *state = State::default();
        if len == 0 || len as usize > MAX_INPUT {
            return 0;
        }
        state.input = vec![0; len as usize];
        state.input.as_mut_ptr() as usize
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_analysis_finish() -> u32 {
    STATE.with_borrow_mut(|state| {
        state.output.clear();
        let input = std::mem::take(&mut state.input);
        let Ok(parsed) = serde_json::from_slice::<serde_json::Value>(&input) else {
            return 0;
        };
        // Bound output amplification from arrays of malformed/null entries.
        for key in ["topics", "tasks", "transcript"] {
            if parsed[key]
                .as_array()
                .is_some_and(|items| items.len() > 8192)
            {
                return 0;
            }
        }
        let result = normalize_analysis_fields(&parsed);
        let Ok(output) = serde_json::to_vec(&result) else {
            return 0;
        };
        if output.len() > MAX_OUTPUT {
            return 0;
        }
        state.output = output;
        state.output.len() as u32
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn shootnote_analysis_output() -> usize {
    STATE.with_borrow(|state| {
        if state.output.is_empty() {
            0
        } else {
            state.output.as_ptr() as usize
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn empty_invalid_and_repeated_finish() {
        assert_eq!(shootnote_analysis_prepare(0), 0);
        assert_eq!(shootnote_analysis_prepare(MAX_INPUT as u32 + 1), 0);
        assert_eq!(shootnote_analysis_output(), 0);
        assert_eq!(shootnote_analysis_finish(), 0);
        assert_ne!(shootnote_analysis_prepare(2), 0);
        assert_eq!(shootnote_analysis_finish(), 0); // unwritten zero bytes
        assert_eq!(shootnote_analysis_finish(), 0);
        assert_eq!(shootnote_analysis_output(), 0);
    }
}
