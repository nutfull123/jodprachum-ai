use shootnote_core::stroke_path::outline_to_svg_path;

#[test]
fn matches_shared_svg_path_fixtures() {
    let fixture = include_str!("../../../tests/fixtures/stroke-path.tsv");
    let mut count = 0;
    for line in fixture.lines().skip(1).filter(|line| !line.is_empty()) {
        let fields: Vec<_> = line.split('\t').collect();
        assert_eq!(fields.len(), 3);
        let points: Vec<[f64; 2]> = if fields[1] == "-" {
            Vec::new()
        } else {
            fields[1]
                .split(';')
                .map(|point| {
                    let values: Vec<f64> =
                        point.split(',').map(|n| n.parse().unwrap()).collect();
                    assert_eq!(values.len(), 2);
                    [values[0], values[1]]
                })
                .collect()
        };
        let expected = if fields[2] == "-" { "" } else { fields[2] };
        assert_eq!(
            outline_to_svg_path(&points).unwrap(),
            expected,
            "case {}",
            fields[0]
        );
        count += 1;
    }
    assert_eq!(count, 15);
}
