use shootnote_core::history::History;
use std::collections::HashMap;

fn encode(stack: &[u32]) -> String {
    if stack.is_empty() {
        "-".to_owned()
    } else {
        stack
            .iter()
            .map(u32::to_string)
            .collect::<Vec<_>>()
            .join(",")
    }
}
#[test]
fn matches_snapshot_history_trace() {
    let Ok(path) = std::env::var("SHOOTNOTE_HISTORY_FIXTURES") else {
        assert!(std::env::var("CI").is_err(), "reference required in CI");
        return;
    };
    let reference = std::fs::read_to_string(path).unwrap();
    let expected: HashMap<_, _> = reference
        .lines()
        .map(|line| line.split_once('\t').unwrap())
        .collect();
    let source = include_str!("../../../tests/fixtures/history-input.tsv");
    let mut count = 0;
    for line in source.lines().filter(|line| !line.starts_with('#')) {
        let (name, ops) = line.split_once('\t').unwrap();
        let mut state = History::new(Some(0_u32));
        let mut trace = Vec::new();
        for op in ops.split(',') {
            match &op[..1] {
                "s" => state.switch(op[1..].parse().ok()),
                "e" => state.edit(op[1..].parse().unwrap(), true),
                "n" => state.edit(op[1..].parse().unwrap(), false),
                "u" => {
                    state.undo();
                }
                "r" => {
                    state.redo();
                }
                _ => panic!("invalid op"),
            }
            trace.push(format!(
                "{}/{}/{}",
                state.active.map_or("-".to_owned(), |v| v.to_string()),
                encode(&state.undo),
                encode(&state.redo)
            ));
        }
        assert_eq!(trace.join("|"), expected[name], "{name}");
        count += 1;
    }
    assert_eq!(count, 12);
    assert_eq!(count, expected.len());
}
