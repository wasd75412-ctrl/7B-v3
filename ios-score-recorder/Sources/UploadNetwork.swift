import Foundation
import Network

enum UploadNetwork {
    private static let monitor = NWPathMonitor()
    private static let queue = DispatchQueue(label: "tw.club7b.upload-network")
    private static var started = false

    static func start() {
        guard !started else { return }
        started = true
        monitor.pathUpdateHandler = { _ in
            DispatchQueue.main.async { RecordingUploadQueue.shared.resume(automatic: true) }
        }
        monitor.start(queue: queue)
    }

    static func isConnected() -> Bool {
        classify().connected
    }

    static func isHotspotOnly() -> Bool {
        classify().hotspotOnly
    }

    private static func classify() -> (connected: Bool, hotspotOnly: Bool) {
        let path = monitor.currentPath
        guard path.status == .satisfied, path.usesInterfaceType(.wifi) else { return (false, false) }
        let addresses = ipv4()
        if addresses.contains(where: isPhoneHotspot) { return (false, true) }
        let lan = addresses.contains { !$0.isEmpty && !isPhoneHotspot($0) }
        if path.isExpensive && !lan { return (false, true) }
        return (true, false)
    }

    // iPhone hotspots use 172.20.10.0/28. 192.168.43.0/24 is the default Android tether.
    static func isPhoneHotspot(_ address: String) -> Bool {
        let parts = address.split(separator: ".").compactMap { Int($0) }
        guard parts.count == 4 else { return false }
        if parts[0] == 172 && parts[1] == 20 && parts[2] == 10 && parts[3] < 16 { return true }
        return parts[0] == 192 && parts[1] == 168 && parts[2] == 43
    }

    private static func ipv4() -> [String] {
        var pointer: UnsafeMutablePointer<ifaddrs>?
        guard getifaddrs(&pointer) == 0, let first = pointer else { return [] }
        defer { freeifaddrs(first) }
        var addresses: [String] = []
        var cursor: UnsafeMutablePointer<ifaddrs>? = first
        while let item = cursor {
            if let address = item.pointee.ifa_addr, address.pointee.sa_family == UInt8(AF_INET) {
                var host = [CChar](repeating: 0, count: Int(NI_MAXHOST))
                if getnameinfo(address, socklen_t(address.pointee.sa_len), &host, socklen_t(host.count), nil, 0, NI_NUMERICHOST) == 0 {
                    addresses.append(String(cString: host))
                }
            }
            cursor = item.pointee.ifa_next
        }
        return addresses
    }
}
