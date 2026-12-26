//! Last-writer-wins selection for existing stroke/item merge semantics.
//! Return source indexes, not reconstructed records, so unknown fields survive.
use std::collections::HashMap;

#[derive(Debug, Clone, Copy)]
pub struct VersionedId<'a> {
    pub id: &'a str,
    pub updated_at: f64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MergeSource {
    Local(usize),
    Remote(usize),
}

#[derive(Debug, PartialEq, Eq)]
pub struct InvalidTimestamp;

pub fn merge_by_id(
    local: &[VersionedId<'_>],
    remote: &[VersionedId<'_>],
) -> Result<Vec<MergeSource>, InvalidTimestamp> {
    if local
        .iter()
        .chain(remote)
        .any(|record| !record.updated_at.is_finite())
    {
        return Err(InvalidTimestamp);
    }
    let mut positions = HashMap::new();
    let mut winners = Vec::new();
    for (i, record) in local.iter().enumerate() {
        let len = winners.len();
        let position = *positions.entry(record.id).or_insert(len);
        let winner = (MergeSource::Local(i), record.updated_at);
        if position == len {
            winners.push(winner);
        } else {
            winners[position] = winner;
        }
    }
    for (i, record) in remote.iter().enumerate() {
        let len = winners.len();
        let position = *positions.entry(record.id).or_insert(len);
        let winner = (MergeSource::Remote(i), record.updated_at);
        if position == len {
            winners.push(winner);
        } else if record.updated_at >= winners[position].1 {
            winners[position] = winner;
        }
    }
    Ok(winners.into_iter().map(|(source, _)| source).collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_nonfinite_timestamp() {
        assert_eq!(
            merge_by_id(
                &[VersionedId {
                    id: "x",
                    updated_at: f64::NAN,
                }],
                &[]
            ),
            Err(InvalidTimestamp)
        );
    }
}
