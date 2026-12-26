use shootnote_render::svg_to_pdf_path;

#[test]
fn all_live_svg_curves_retain_geometry() {
    let Ok(path) = std::env::var("SHOOTNOTE_OUTLINE_FIXTURES") else {
        assert!(std::env::var("CI").is_err(), "reference required in CI");
        return;
    };
    let data = std::fs::read_to_string(path).expect("live outline reference");
    let mut count = 0;
    for line in data.lines() {
        let fields: Vec<_> = line.split('\t').collect();
        let svg = if fields[6] == "-" { "" } else { fields[6] };
        let pdf = svg_to_pdf_path(svg).unwrap();
        count += 1;
        if svg.is_empty() {
            assert!(pdf.is_empty());
            continue;
        }
        let mut s = svg.split_whitespace();
        let mut p = pdf.lines();
        assert_eq!(s.next(), Some("M"));
        let mut start: [f64; 2] = [
            s.next().unwrap().parse().unwrap(),
            s.next().unwrap().parse().unwrap(),
        ];
        let first: Vec<&str> = p.next().unwrap().split_whitespace().collect();
        assert_eq!(first[2], "m");
        assert_eq!(first[0].parse::<f64>().unwrap(), start[0]);
        assert_eq!(first[1].parse::<f64>().unwrap(), start[1]);
        while let Some("Q") = s.next() {
            let q: [f64; 4] = std::array::from_fn(|_| s.next().unwrap().parse().unwrap());
            let c: Vec<&str> = p.next().unwrap().split_whitespace().collect();
            assert_eq!(c[6], "c");
            let c: [f64; 6] = std::array::from_fn(|i| c[i].parse().unwrap());
            for t in [0.25_f64, 0.5, 0.75, 1.0] {
                let u = 1.0 - t;
                for axis in 0..2 {
                    let quadratic = u * u * start[axis]
                        + 2.0 * u * t * q[axis]
                        + t * t * q[axis + 2];
                    let cubic = u.powi(3) * start[axis]
                        + 3.0 * u * u * t * c[axis]
                        + 3.0 * u * t * t * c[axis + 2]
                        + t.powi(3) * c[axis + 4];
                    assert!((quadratic - cubic).abs() < 1e-6, "{}", fields[0]);
                }
            }
            start = [q[2], q[3]];
        }
        assert_eq!(p.next(), Some("h"));
        assert!(p.next().is_none());
    }
    assert_eq!(count, 54);
}
