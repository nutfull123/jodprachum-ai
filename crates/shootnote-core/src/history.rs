//! Snapshot ordering only. Persistence, sync timestamps and transactions stay outside.
#[derive(Debug)]
pub struct History<T> {
    pub active: Option<T>,
    pub undo: Vec<T>,
    pub redo: Vec<T>,
}

impl<T> History<T> {
    pub fn new(active: Option<T>) -> Self {
        Self {
            active,
            undo: Vec::new(),
            redo: Vec::new(),
        }
    }

    pub fn switch(&mut self, active: Option<T>) {
        self.active = active;
        self.undo.clear();
        self.redo.clear();
    }

    pub fn edit(&mut self, next: T, push_history: bool) {
        if let Some(previous) = self.active.replace(next).filter(|_| push_history) {
            let drop_count = self.undo.len().saturating_sub(24);
            self.undo.drain(..drop_count);
            self.undo.push(previous);
            self.redo.clear();
        }
    }

    pub fn undo(&mut self) -> bool {
        if self.active.is_none() || self.undo.is_empty() {
            return false;
        }
        let previous = self.undo.pop().expect("nonempty undo");
        let active = self.active.replace(previous).expect("active snapshot");
        self.redo.push(active);
        true
    }

    pub fn redo(&mut self) -> bool {
        if self.active.is_none() || self.redo.is_empty() {
            return false;
        }
        let next = self.redo.pop().expect("nonempty redo");
        let active = self.active.replace(next).expect("active snapshot");
        self.undo.push(active);
        true
    }
}
